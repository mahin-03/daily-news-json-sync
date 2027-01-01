/**
 * Free Firebase Cloud Messaging (FCM HTTP v1) sender for News 360X.
 * - Zero extra npm dependencies (uses Node 22 built-in crypto + fetch).
 * - Safely skips (exit 0) if FIREBASE_SERVICE_ACCOUNT secret is not set yet.
 * - Sends a clean generic Bangla notification ONLY when brand-new articles appear,
 *   respecting max 5 pushes/Dhaka-day and a 90-minute cooldown between pushes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const FEED_PATH = path.join(ROOT, 'dist', 'feed.json');
const STATE_PATH = path.join(ROOT, 'state', 'fcm_state.json');
const PREV_FEED_PATH = process.env.PREV_FEED_PATH || '/tmp/prev_feed.json';
const TOPIC = process.env.FCM_TOPIC || 'news360x_all';
const MAX_PER_DAY = 5;
const MIN_COOLDOWN_MS = 90 * 60 * 1000; // 90 minutes
const ACTIVE_START_HOUR_DHAKA = 9;  // 9:00 AM Asia/Dhaka
const ACTIVE_END_HOUR_DHAKA = 22;   // 10:00 PM Asia/Dhaka (exclusive: stops at 22:00)

function getDhakaHour(date = new Date()) {
  return new Date(date.getTime() + 6 * 3600 * 1000).getUTCHours();
}

function getDhakaDateKey(date = new Date()) {
  return new Date(date.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: serviceAccount.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64Url(signer.sign(String(serviceAccount.private_key).replace(/\\n/g, '\n')));
  const jwt = `${unsigned}.${signature}`;

  const tokenRes = await fetch(serviceAccount.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(`OAuth token error (${tokenRes.status}): ${JSON.stringify(tokenJson).slice(0, 200)}`);
  }
  return tokenJson.access_token;
}

async function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!rawSa) {
    console.log('FCM skipped: FIREBASE_SERVICE_ACCOUNT secret is not configured yet.');
    return;
  }

  let sa;
  try {
    sa = JSON.parse(rawSa);
  } catch (err) {
    console.error('FCM skipped: FIREBASE_SERVICE_ACCOUNT is not valid JSON:', err.message);
    return;
  }
  if (!sa.project_id || !sa.client_email || !sa.private_key) {
    console.error('FCM skipped: service account JSON missing project_id/client_email/private_key.');
    return;
  }

  const currentFeed = await readJsonSafe(FEED_PATH, null);
  if (!currentFeed || !Array.isArray(currentFeed.articles) || currentFeed.articles.length === 0) {
    console.log('FCM skipped: current feed.json is empty.');
    return;
  }

  const prevFeed = await readJsonSafe(PREV_FEED_PATH, null);
  const state = await readJsonSafe(STATE_PATH, {
    dhakaDate: getDhakaDateKey(),
    sentToday: 0,
    lastSentAt: null,
    lastNotifiedIds: [],
  });

  const today = getDhakaDateKey();
  if (state.dhakaDate !== today) {
    state.dhakaDate = today;
    state.sentToday = 0;
  }

  const dhakaHour = getDhakaHour();
  if (dhakaHour < ACTIVE_START_HOUR_DHAKA || dhakaHour >= ACTIVE_END_HOUR_DHAKA) {
    console.log(`FCM skipped: quiet hours active (Dhaka hour=${dhakaHour}:00, allowed ${ACTIVE_START_HOUR_DHAKA}:00-${ACTIVE_END_HOUR_DHAKA}:00).`);
    return;
  }
  if (state.sentToday >= MAX_PER_DAY) {
    console.log(`FCM skipped: daily cap reached (${state.sentToday}/${MAX_PER_DAY}) for ${today}.`);
    return;
  }

  if (state.lastSentAt) {
    const elapsed = Date.now() - new Date(state.lastSentAt).getTime();
    if (elapsed < MIN_COOLDOWN_MS) {
      const waitMin = Math.ceil((MIN_COOLDOWN_MS - elapsed) / 60000);
      console.log(`FCM skipped: cooldown active (${waitMin} min left).`);
      return;
    }
  }

  const knownIds = new Set([
    ...(Array.isArray(state.lastNotifiedIds) ? state.lastNotifiedIds : []),
    ...((prevFeed && Array.isArray(prevFeed.articles)) ? prevFeed.articles.map((a) => a.id) : []),
  ]);

  const newArticles = currentFeed.articles.filter((a) => a?.id && !knownIds.has(a.id));
  if (newArticles.length === 0) {
    console.log('FCM skipped: no brand-new articles detected.');
    return;
  }

  // First-ever baseline run (no prev feed & no state ids): seed baseline without blasting users
  if (knownIds.size === 0 && !state.lastSentAt) {
    state.lastNotifiedIds = currentFeed.articles.slice(0, 200).map((a) => a.id);
    await fs.mkdir(path.dirname(STATE_PATH), { recursive: true });
    await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');
    console.log('FCM baseline seeded with', state.lastNotifiedIds.length, 'existing article IDs (no initial spam).');
    return;
  }

  const accessToken = await getAccessToken(sa);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  const message = {
    message: {
      topic: TOPIC,
      notification: {
        title: 'News 360X · নতুন সংবাদ',
        body: 'সর্বশেষ খবর প্রকাশিত হয়েছে — পড়তে ট্যাপ করুন।',
      },
      data: {
        action: 'open_home',
        route: 'home',
        dhakaDate: today,
        newCount: String(newArticles.length),
      },
      android: {
        priority: 'high',
        notification: {
          channel_id: 'news360x_breaking_channel',
          sound: 'default',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    },
  };

  const fcmRes = await fetch(fcmUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(15000),
  });
  const fcmText = await fcmRes.text();
  if (!fcmRes.ok) {
    throw new Error(`FCM send failed (${fcmRes.status}): ${fcmText.slice(0, 300)}`);
  }

  state.sentToday += 1;
  state.lastSentAt = new Date().toISOString();
  state.lastNotifiedIds = Array.from(
    new Set([...currentFeed.articles.map((a) => a.id), ...(state.lastNotifiedIds || [])]),
  ).slice(0, 300);

  await fs.mkdir(path.dirname(STATE_PATH), { recursive: true });
  await fs.writeFile(STATE_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');
  console.log(
    `FCM sent OK (${state.sentToday}/${MAX_PER_DAY} today, ${newArticles.length} new articles):`,
    fcmText,
  );
}

main().catch((err) => {
  console.log(`::warning::FCM error (non-fatal): ${err?.message || err}`);
  console.error('FCM error (non-fatal):', err?.message || err);
  process.exit(0);
});
