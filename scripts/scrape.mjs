import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const STATE_DIR = path.join(ROOT, 'state');
const FIRST_SEEN_PATH = path.join(STATE_DIR, 'first_seen.json');

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache',
};

const CATEGORY_LABELS = {
  all: 'All',
  national: 'Bangladesh',
  jobs: 'Jobs',
  politics: 'Politics',
  international: 'World',
  economy: 'Economy',
  sports: 'Sports',
  tech: 'Tech',
  games: 'Games',
  entertainment: 'Entertainment',
  education: 'Education',
  lifestyle: 'Lifestyle',
  opinion: 'Opinion',
};

const PORTALS = [
  { id: 'prothomalo', nameBn: 'প্রথম আলো', nameEn: 'Prothom Alo', domain: 'prothomalo.com', src: 'https://www.prothomalo.com/feed', color: '#D92B2B', shortMark: 'প্রআ' },
  { id: 'bdnews24', nameBn: 'বিডিনিউজ২৪', nameEn: 'bdnews24.com', domain: 'bangla.bdnews24.com', src: 'https://bangla.bdnews24.com/', color: '#DC2626', shortMark: '২৪' },
  { id: 'dailystar', nameBn: 'দ্য ডেইলি স্টার', nameEn: 'The Daily Star Bangla', domain: 'bangla.thedailystar.net', src: 'https://bangla.thedailystar.net/', color: '#1E293B', shortMark: 'DS' },
  { id: 'tbsnews', nameBn: 'দ্য বিজনেস স্ট্যান্ডার্ড', nameEn: 'The Business Standard', domain: 'tbsnews.net', src: 'https://www.tbsnews.net/bangla', color: '#4338CA', shortMark: 'TBS' },
  { id: 'bhorerkagoj', nameBn: 'ভোরের কাগজ', nameEn: 'Bhorer Kagoj', domain: 'bhorerkagoj.net', src: 'https://www.bhorerkagoj.net/national', color: '#B91C1C', shortMark: 'ভোকা' },
  { id: 'mzamin', nameBn: 'মানবজমিন', nameEn: 'Manab Zamin', domain: 'mzamin.com', src: 'https://www.mzamin.com/', color: '#991B1B', shortMark: 'মায' },
  { id: 'ajkerpatrika', nameBn: 'আজকের পত্রিকা', nameEn: 'Ajker Patrika', domain: 'ajkerpatrika.com', src: 'https://www.ajkerpatrika.com/', color: '#1D4ED8', shortMark: 'আপ' },
  { id: 'channelionline', nameBn: 'চ্যানেল আই অনলাইন', nameEn: 'Channel i Online', domain: 'channelionline.com', src: 'https://www.channelionline.com/feed/', color: '#0E7490', shortMark: 'চ্যাআই' },
  { id: 'ntvbd', nameBn: 'এনটিভি অনলাইন', nameEn: 'NTV Online', domain: 'ntvbd.com', src: 'https://www.ntvbd.com/', color: '#0284C7', shortMark: 'NTV' },
  { id: 'rtvonline', nameBn: 'আরটিভি অনলাইন', nameEn: 'RTV Online', domain: 'rtvonline.com', src: 'https://www.rtvonline.com/national', color: '#EA580C', shortMark: 'RTV' },
  { id: 'ekusheytv', nameBn: 'একুশে টেলিভিশন', nameEn: 'Ekushey TV', domain: 'ekushey-tv.com', src: 'https://www.ekushey-tv.com/', color: '#BE123C', shortMark: 'ETV' },
  { id: 'sarabangla', nameBn: 'সারাবাংলা', nameEn: 'Sarabangla', domain: 'sarabangla.net', src: 'https://sarabangla.net/wp-json/wp/v2/posts?per_page=10&_embed', color: '#0F766E', shortMark: 'সাবা' },
  { id: 'unb', nameBn: 'ইউএনবি বাংলা', nameEn: 'UNB Bangla', domain: 'unb.com.bd', src: 'https://unb.com.bd/bangla', color: '#166534', shortMark: 'UNB' },
  { id: 'thedailycampus', nameBn: 'দ্য ডেইলি ক্যাম্পাস', nameEn: 'The Daily Campus', domain: 'thedailycampus.com', src: 'https://thedailycampus.com/', color: '#7C3AED', shortMark: 'TDC' },
  { id: 'bbc_bangla', nameBn: 'বিবিসি বাংলা', nameEn: 'BBC Bangla', domain: 'bbc.com/bengali', src: 'https://feeds.bbci.co.uk/bengali/rss.xml', color: '#B91C1C', shortMark: 'BBC' },
  { id: 'dw_bangla', nameBn: 'ডয়চে ভেলে বাংলা', nameEn: 'DW Bangla', domain: 'dw.com/bn', src: 'https://rss.dw.com/xml/rss-ben-all', color: '#0369A1', shortMark: 'DW' },
];

const GAMING_PORTALS = [
  { id: 'eurogamer', nameBn: 'Eurogamer', nameEn: 'Eurogamer', domain: 'eurogamer.net', src: 'https://www.eurogamer.net/feed/news', color: '#0090E3', shortMark: 'EG', isGaming: true, limit: 6 },
  { id: 'pcgamer', nameBn: 'PC Gamer', nameEn: 'PC Gamer', domain: 'pcgamer.com', src: 'https://www.pcgamer.com/rss/', color: '#DC2626', shortMark: 'PCG', isGaming: true, limit: 6 },
  { id: 'gamespot', nameBn: 'GameSpot', nameEn: 'GameSpot', domain: 'gamespot.com', src: 'https://www.gamespot.com/feeds/news/', color: '#D97706', shortMark: 'GS', isGaming: true, limit: 6 },
  { id: 'pocketgamer', nameBn: 'Pocket Gamer', nameEn: 'Pocket Gamer', domain: 'pocketgamer.com', src: 'https://www.pocketgamer.com/index.rss', color: '#7C3AED', shortMark: 'PG', isGaming: true, limit: 6 },
  { id: 'pushsquare', nameBn: 'Push Square', nameEn: 'Push Square', domain: 'pushsquare.com', src: 'https://www.pushsquare.com/feeds/latest', color: '#003087', shortMark: 'PS', isGaming: true, limit: 6 },
  { id: 'ign', nameBn: 'IGN', nameEn: 'IGN', domain: 'ign.com', src: 'https://feeds.feedburner.com/ign/games-all', color: '#BF1313', shortMark: 'IGN', isGaming: true, limit: 6 },
  { id: 'gematsu', nameBn: 'Gematsu', nameEn: 'Gematsu', domain: 'gematsu.com', src: 'https://www.gematsu.com/feed', color: '#0D9488', shortMark: 'GM', isGaming: true, limit: 6 },
  { id: 'kotaku', nameBn: 'Kotaku', nameEn: 'Kotaku', domain: 'kotaku.com', src: 'https://kotaku.com/rss', color: '#E11D48', shortMark: 'KT', isGaming: true, limit: 6 },
  { id: 'vgc', nameBn: 'VGC', nameEn: 'Video Games Chronicle', domain: 'videogameschronicle.com', src: 'https://www.videogameschronicle.com/feed/', color: '#111827', shortMark: 'VGC', isGaming: true, limit: 6 },
  { id: 'polygon', nameBn: 'Polygon', nameEn: 'Polygon', domain: 'polygon.com', src: 'https://www.polygon.com/rss/index.xml', color: '#DB2777', shortMark: 'PLG', isGaming: true, limit: 6 },
];

const EXTRA_JOB_PORTALS = [
  { id: 'jagonews24', nameBn: 'জাগোনিউজ২৪', nameEn: 'Jagonews24', domain: 'jagonews24.com', src: 'https://www.jagonews24.com/rss/rss.xml', color: '#16A34A', shortMark: 'JN24' },
];

const PORTAL_BY_ID = Object.fromEntries([...PORTALS, ...GAMING_PORTALS, ...EXTRA_JOB_PORTALS].map((p) => [p.id, p]));

const HTML_LINK_PATTERNS = {
  bdnews24: /^\/[a-z-]+\/[a-z0-9]{8,}$|^https:\/\/bangla\.bdnews24\.com\/[a-z-]+\/[a-z0-9]{8,}$/i,
  dailystar: /\/news\/[a-z0-9-]+\/news-\d+|\/[a-z0-9-]+\/news\/[a-z0-9-]+-\d+$/i,
  tbsnews: /\/bangla\/.*news-details-\d+/i,
  bhorerkagoj: /\/[a-z-]+\/\d{5,}$/i,
  mzamin: /\/article\/\d+/i,
  ajkerpatrika: /\/[a-z-]+\/aj[a-z0-9]{8,}$/i,
  rtvonline: /\/[a-z-]+(?:\/[a-z-]+)?\/\d{5,}$/i,
  ekusheytv: /\/\d{6,}$/i,
  unb: /\/category\/.+\/\d{4,}$/i,
  thedailycampus: /\/[a-z-]+\/\d{5,}$/i,
  ntvbd: /\/[a-z-]+\/news-\d+/i,
  sarabangla: /\/post\/[^/?#]+\/?$/i,
};

const SECTION_CONFIGS = [
  // Jobs (5) — 72h retention
  // Prothom Alo chakri fetched via official collections/home-chakri JSON API in main()
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/career', category: 'jobs', pattern: null, limit: 10 },
  { portalId: 'bhorerkagoj', url: 'https://www.bhorerkagoj.net/career', category: 'jobs', pattern: null, limit: 8 },
  { portalId: 'rtvonline', url: 'https://www.rtvonline.com/jobs', category: 'jobs', pattern: null, limit: 10 },
  { portalId: 'ntvbd', url: 'https://www.ntvbd.com/career', category: 'jobs', pattern: null, limit: 10 },
  // Economy (5)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/business', category: 'economy', pattern: /\/business\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'tbsnews', url: 'https://www.tbsnews.net/bangla/economy', category: 'economy', pattern: null, limit: 6 },
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/business', category: 'economy', pattern: null, limit: 6 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/business', category: 'economy', pattern: null, limit: 6 },
  { portalId: 'bdnews24', url: 'https://bangla.bdnews24.com/economy', category: 'economy', pattern: /\/(?:economy|business)\/[a-z0-9]{6,}$/i, limit: 6 },
  // Lifestyle (4)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/lifestyle', category: 'lifestyle', pattern: /\/lifestyle\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/lifestyle', category: 'lifestyle', pattern: null, limit: 6 },
  { portalId: 'ntvbd', url: 'https://www.ntvbd.com/lifestyle', category: 'lifestyle', pattern: null, limit: 6 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/life-living', category: 'lifestyle', pattern: null, limit: 6 },
  // Tech (6)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/technology', category: 'tech', pattern: /\/technology\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/tech-startup', category: 'tech', pattern: null, limit: 6 },
  { portalId: 'sarabangla', url: 'https://sarabangla.net/category/tech/', category: 'tech', pattern: null, limit: 6 },
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/technology', category: 'tech', pattern: null, limit: 6 },
  { portalId: 'ntvbd', url: 'https://www.ntvbd.com/tech', category: 'tech', pattern: null, limit: 6 },
  { portalId: 'bdnews24', url: 'https://bangla.bdnews24.com/tech', category: 'tech', pattern: /\/tech\/[a-z0-9]{6,}$/i, limit: 6 },
  // Sports (6)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/sports', category: 'sports', pattern: /\/sports\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/sports', category: 'sports', pattern: null, limit: 6 },
  { portalId: 'rtvonline', url: 'https://www.rtvonline.com/sports', category: 'sports', pattern: null, limit: 6 },
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/sports', category: 'sports', pattern: null, limit: 6 },
  { portalId: 'ntvbd', url: 'https://www.ntvbd.com/sports', category: 'sports', pattern: null, limit: 6 },
  { portalId: 'bdnews24', url: 'https://bangla.bdnews24.com/sport', category: 'sports', pattern: /\/sport\/[a-z0-9]{6,}$/i, limit: 6 },
  // Entertainment (3)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/entertainment', category: 'entertainment', pattern: /\/entertainment\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/entertainment', category: 'entertainment', pattern: null, limit: 6 },
  { portalId: 'ntvbd', url: 'https://www.ntvbd.com/entertainment', category: 'entertainment', pattern: null, limit: 6 },
  // Education (2)
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/education', category: 'education', pattern: /\/education\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 6 },
  { portalId: 'ajkerpatrika', url: 'https://www.ajkerpatrika.com/education', category: 'education', pattern: null, limit: 6 },
  // Opinion (5) — 72h retention
  { portalId: 'prothomalo', url: 'https://www.prothomalo.com/opinion', category: 'opinion', pattern: /\/opinion\/(?:[a-z0-9-]+\/)+[a-z0-9]{6,}$/i, limit: 8 },
  { portalId: 'dailystar', url: 'https://bangla.thedailystar.net/opinion', category: 'opinion', pattern: /\/opinion\/.*\d{5,}/i, limit: 8 },
  { portalId: 'tbsnews', url: 'https://www.tbsnews.net/bangla/opinion', category: 'opinion', pattern: null, limit: 8 },
  { portalId: 'sarabangla', url: 'https://sarabangla.net/category/opinion/', category: 'opinion', pattern: /\/(?:opinion|editors-note|column)\/post-\d+/i, limit: 8 },
  { portalId: 'bdnews24', url: 'https://bangla.bdnews24.com/opinion', category: 'opinion', pattern: /\/opinion\/[a-z0-9]{6,}$/i, limit: 8 },
];

const INDEX_WORDS = new Set([
  'index', 'index.html', 'index.htm', 'index.php', 'home',
  'bangla', 'bn', 'en', 'english', 'online', 'latest', 'all', 'news',
  'national', 'bangladesh', 'international', 'world', 'politics',
  'economy', 'business', 'sports', 'cricket', 'football',
  'entertainment', 'tech', 'technology', 'opinion', 'editorial',
  'lifestyle', 'health', 'education', 'career', 'jobs', 'chakri',
  'religion', 'islam', 'special', 'archive', 'today', 'edition',
  'category', 'section', 'topic', 'tag',
]);

const blockedUrls = new Set();

function getDhakaDateKey(date = new Date()) {
  const dhakaMs = date.getTime() + 6 * 3600 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 10);
}

function normalizeBn(text) {
  return String(text || '')
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .replace(/\u09DC/g, '\u09A1\u09BC')
    .replace(/\u09DD/g, '\u09A2\u09BC')
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '');
}

function cleanSpaces(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function stripHtml(raw) {
  if (!raw) return '';
  const $ = cheerio.load(`<div>${String(raw)}</div>`);
  return cleanSpaces(
    $('div')
      .text()
      .replace(/\u00A0/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s*The post\s+.+?\s+appeared first on\s+[^.]+\.?\s*$/i, '')
      .replace(/\s*\[\u2026\]|\s*\[\.\.\.\]/g, '…')
  );
}

function isBlockedCloudflarePath(url) {
  const l = String(url || '').toLowerCase();
  return l.includes('/cdn-cgi/') || l.includes('email-protection') || l.includes('[email protected]');
}

function isCloudflareBlockPage(body) {
  if (!body) return false;
  return (
    body.includes('Just a moment') ||
    body.includes('cf-browser-verification') ||
    body.includes('__cf_chl_opt') ||
    body.includes('Enable JavaScript and cookies to continue') ||
    body.includes('You are unable to access this email address') ||
    (body.includes('Email Protection') && (body.includes('Cloudflare') || body.includes('cdn-cgi')))
  );
}

function isSafeUrl(raw) {
  try {
    const u = new URL(raw);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

function normalizeUrl(raw, baseUrl) {
  if (!raw) return null;
  const t = String(raw).trim();
  if (!t || t.startsWith('data:') || t.startsWith('javascript:')) return null;
  try {
    const resolved = new URL(t, baseUrl).toString();
    if (!isSafeUrl(resolved) || isBlockedCloudflarePath(resolved)) return null;
    return resolved;
  } catch {
    return null;
  }
}

function upgradeImageUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();

    // Unwrap UNB compressed 170x99 proxy URLs -> direct full-res WebP image
    if (host.includes('unb.com.bd') && u.pathname.toLowerCase().includes('/compressed')) {
      const inner = u.searchParams.get('url');
      if (inner && isSafeUrl(inner) && !isBadImageUrl(inner)) {
        return upgradeImageUrl(inner);
      }
    }

    // Rewrite Daily Star Drupal image styles (which serve image/avif even on .jpg URLs)
    // to styles/social_share/public/... (guaranteed JPEG/PNG across all Android versions)
    if (host.includes('thedailystar.net')) {
      const m = u.pathname.match(/^(\/sites\/default\/files\/styles\/)([^/]+)(\/public\/.+)$/i);
      if (m) {
        const cleanRest = m[3].replace(/\.avif$/i, '');
        if (m[2].toLowerCase() !== 'social_share' || cleanRest !== m[3]) {
          u.pathname = `${m[1]}social_share${cleanRest}`;
          u.search = '';
          return u.toString();
        }
      } else if (/\.avif$/i.test(u.pathname)) {
        u.pathname = u.pathname.replace(/\.avif$/i, '');
        return u.toString();
      }
    }

    // Upgrade tiny 280-300px thumbnails on Prothom Alo & bdnews24 -> crisp 640px JPEG
    if (host.includes('media.prothomalo.com') || host.includes('media.assettype.com')) {
      const w = Number(u.searchParams.get('w') || '0');
      if (w > 0 && w < 480) {
        u.searchParams.set('w', '640');
        return u.toString();
      }
    }

    // Upgrade tiny 240px BBC Bangla thumbnails -> crisp 640px JPEG
    if (host === 'ichef.bbci.co.uk') {
      const upgraded = u.pathname.replace(/^(\/ace\/(?:ws|standard)\/)240(\/.+)$/i, '$1640$2');
      if (upgraded !== u.pathname) {
        u.pathname = upgraded;
        return u.toString();
      }
    }

    return u.toString();
  } catch {
    return rawUrl;
  }
}

function isIndexOrHomepageUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const segs = u.pathname
      .split('/')
      .map((s) => s.toLowerCase().trim())
      .filter(Boolean);
    if (segs.length === 0) return true;
    if (segs.length === 1 && INDEX_WORDS.has(segs[0])) return true;
    if (segs.length === 2 && INDEX_WORDS.has(segs[0]) && INDEX_WORDS.has(segs[1])) return true;
    return false;
  } catch {
    return true;
  }
}

function isMediaUrl(url) {
  return /\/(video|videos|video-gallery|photo|photos|photo-gallery|fun|av)\//i.test(url);
}

function isBadImageUrl(url) {
  if (!url) return true;
  const l = url.toLowerCase();
  if (!l.startsWith('http://') && !l.startsWith('https://')) return true;
  if (l.endsWith('.svg') || l.includes('.svg?')) return true;
  return (
    l.includes('logo') ||
    l.includes('favicon') ||
    l.includes('default-img') ||
    l.includes('placeholder') ||
    l.includes('avatar') ||
    l.includes('spacer.')
  );
}

function isJunkParagraph(p) {
  const t = cleanSpaces(p);
  if (t.length < 24) return true;
  const l = t.toLowerCase();
  return (
    l.includes('tap to read full story') ||
    l.includes('all rights reserved') ||
    l.includes('copyright ©') ||
    l.includes('সর্বস্বত্ব সংরক্ষিত') ||
    l.includes('গুগল নিউজে আমাদের ফলো') ||
    l.includes('follow us on') ||
    l.includes('subscribe to') ||
    l.includes('sign up for our') ||
    l.includes('sign up to our') ||
    l.includes('get the best') && l.includes('inbox') ||
    l.includes('if you buy something') ||
    l.includes('we may earn a commission') ||
    l.includes('affiliate link') ||
    l.includes('contact the author') ||
    l.includes('terms of use') && l.includes('privacy policy') ||
    l.includes('view full post') ||
    l.includes('read the full article on') ||
    l.includes('enable javascript') ||
    l.includes('email protection') ||
    l.includes('cloudflare') ||
    l.includes('আরও পড়ুন') ||
    l.includes('আরও পড়ুন') ||
    l.includes('আরও দেখুন') ||
    l.includes('সম্পর্কিত খবর') ||
    l.includes('এ সম্পর্কিত') ||
    l.includes('বিস্তারিত পড়ুন') ||
    l.includes('বিস্তারিত পড়ুন') ||
    l.includes('সর্বশেষ খবর') ||
    l.includes('ভিডিও দেখুন') ||
    l.includes('ছবিতে দেখুন') ||
    l.includes('শেয়ার করুন') ||
    l.includes('শেয়ার করুন') ||
    (t.match(/ঘণ্টা আগে|মিনিট আগে/g) || []).length >= 2
  );
}

function isPhotoGalleryTitle(title) {
  const t = cleanSpaces(title);
  return /(দেখুন\s*[০-৯0-9]+\s*ছবি|ছবিতে\s*দেখুন|ফটো\s*গ্যালারি)/i.test(t);
}

function hasRealSummary(title, summary) {
  const s = cleanSpaces(summary);
  if (s.length < 24) return false;
  if (s.includes('\uFFFD')) return false;
  const t = cleanSpaces(title).toLowerCase();
  const sl = s.toLowerCase();
  if (sl === t) return false;
  if (sl.includes('tap to read full story')) return false;
  return true;
}

function looksTruncatedSnippet(text) {
  const s = cleanSpaces(text);
  if (!s) return true;
  if (/\.\.\.$|…$/.test(s)) return false;
  return !/[।৷.!?…"”’"')\]]$/.test(s);
}

function lastSentenceEnd(text, minIdx = 40) {
  let best = -1;
  for (let i = text.length - 1; i >= minIdx; i--) {
    const ch = text[i];
    if (ch === '।' || ch === '৷' || ch === '!' || ch === '?' || ch === '.') {
      if (ch === '.') {
        // Avoid cutting inside ellipses (...), decimal numbers (10.5), or short abbreviations (ড.)
        if ((i > 0 && text[i - 1] === '.') || (i < text.length - 1 && text[i + 1] === '.')) continue;
        if (i > 0 && i < text.length - 1 && /[0-9০-৯]/.test(text[i - 1]) && /[0-9০-৯]/.test(text[i + 1])) continue;
      }
      best = i;
      break;
    }
  }
  return best;
}

function makeSummary(lead, title, maxLen = 220) {
  const cleanLead = cleanSpaces(String(lead || '').replace(/\u00A0/g, ' ').replace(/&nbsp;/gi, ' '));
  const normTitle = cleanSpaces(title).toLowerCase();
  if (cleanLead.length < 24 || cleanLead.toLowerCase() === normTitle) return '';

  // Strip stray "। ..." or space before ellipsis
  const normLead = cleanLead
    .replace(/([।৷?!])\s*(?:\.{2,}|…)$/u, '$1')
    .replace(/\s+(\.{2,}|…)$/u, '...');

  // Keep already-clean ellipsis summaries intact (avoid slicing off trailing dots)
  if ((normLead.endsWith('...') || normLead.endsWith('…')) && normLead.length <= maxLen + 8) {
    return normLead;
  }

  if (normLead.length <= maxLen) {
    if (!looksTruncatedSnippet(normLead)) return normLead;
    // If source snippet ended mid-word without punctuation, cut back cleanly
    const sentIdx = lastSentenceEnd(normLead, 40);
    if (sentIdx >= 40) return normLead.slice(0, sentIdx + 1).trim();
    const lastSpace = normLead.lastIndexOf(' ');
    if (lastSpace > 24) return `${normLead.slice(0, lastSpace).trim()}...`;
    return `${normLead}...`;
  }

  const cut = normLead.slice(0, maxLen);
  const sentIdx = lastSentenceEnd(cut, 90);
  if (sentIdx >= 90) return cut.slice(0, sentIdx + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}...`;
}

function cleanTitle(raw, portal) {
  let text = stripHtml(raw);
  const sepPatterns = [
    new RegExp(`\\s*[|\\-–—]\\s*(?:${escapeRegExp(portal.nameEn)}|${escapeRegExp(portal.nameBn)})\\s*$`, 'i'),
    /\s*[|\-–—]\s*BBC\s+News\s+বাংলা\s*$/i,
    /\s*[|]\s*[^|]{2,40}$/,
  ];
  for (const rx of sepPatterns) {
    const next = text.replace(rx, '').trim();
    if (next.length >= 10) text = next;
  }
  return cleanSpaces(text);
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseFlexibleDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d;
  return null;
}

function clampIsoDate(raw) {
  const d = parseFlexibleDate(raw);
  if (!d) return new Date().toISOString();
  const now = Date.now();
  if (d.getTime() > now + 5 * 60 * 1000) return new Date(now).toISOString();
  return d.toISOString();
}

function isRecentEnoughForFeed(iso, category = '') {
  const d = parseFlexibleDate(iso);
  if (!d) return false;
  const todayDhaka = getDhakaDateKey();
  const itemDhaka = getDhakaDateKey(d);
  if (itemDhaka === todayDhaka) return true;
  const ageHours = (Date.now() - d.getTime()) / (3600 * 1000);
  const maxHours = category === 'jobs' ? 120 : (category === 'opinion' ? 72 : 30);
  return ageHours >= -1 && ageHours <= maxHours;
}

function categoryFromUrlOrCats(url, cats = []) {
  const u = String(url || '').toLowerCase();
  const c = normalizeBn(cats.join(' ')).toLowerCase();
  const hasSeg = (seg) => u.includes(`/${seg}/`) || u.endsWith(`/${seg}`) || u.includes(`/${seg}-`);

  if (hasSeg('chakri') || hasSeg('jago-jobs') || hasSeg('job-circular') || hasSeg('career') || hasSeg('jobs') || hasSeg('job') ||
      c.includes('চাকরি') || c.includes('ক্যারিয়ার') || c.includes('jago-jobs') || /\b(jobs?|career|recruitment|vacancy)\b/.test(c)) {
    return 'jobs';
  }
  if (/eurogamer\.net|pcgamer\.com|gamespot\.com|pocketgamer\.com|pushsquare\.com|ign\.com|gematsu\.com|kotaku\.com|videogameschronicle\.com|polygon\.com/.test(u)) {
    return 'games';
  }
  if (hasSeg('opinion') || hasSeg('editorial') || hasSeg('column') || hasSeg('motamot') ||
      c.includes('মতামত') || c.includes('সম্পাদকীয়') || c.includes('কলাম') || c.includes('opinion') || c.includes('editorial')) {
    return 'opinion';
  }
  if (hasSeg('sports') || hasSeg('sport') || hasSeg('khela') || hasSeg('cricket') || hasSeg('football') ||
      c.includes('খেলা') || c.includes('ক্রিকেট') || c.includes('ফুটবল') || c.includes('sports')) {
    return 'sports';
  }
  if (hasSeg('tech') || hasSeg('technology') || hasSeg('tech-startup') || hasSeg('ict') ||
      c.includes('প্রযুক্তি') || c.includes('তথ্যপ্রযুক্তি') || c.includes('tech')) {
    return 'tech';
  }
  if (hasSeg('entertainment') || hasSeg('binodon') || hasSeg('culture') || hasSeg('glitz') ||
      c.includes('বিনোদন') || c.includes('entertainment')) {
    return 'entertainment';
  }
  if (hasSeg('education') || hasSeg('shikkha') || hasSeg('campus') ||
      c.includes('শিক্ষা') || c.includes('ক্যাম্পাস') || c.includes('education')) {
    return 'education';
  }
  if (hasSeg('economy') || hasSeg('business') || hasSeg('banking') || hasSeg('money') || hasSeg('trade') ||
      c.includes('অর্থনীতি') || c.includes('ব্যবসা') || c.includes('বাণিজ্য') || c.includes('economy') || c.includes('business')) {
    return 'economy';
  }
  if (hasSeg('politics') || hasSeg('rajniti') || c.includes('রাজনীতি') || c.includes('politics')) {
    return 'politics';
  }
  if (hasSeg('world') || hasSeg('international') || hasSeg('global') || hasSeg('bidesh') ||
      c.includes('আন্তর্জাতিক') || c.includes('বিশ্ব') || c.includes('international') || c.includes('world')) {
    return 'international';
  }
  if (hasSeg('lifestyle') || hasSeg('health') || hasSeg('living') || hasSeg('food') || hasSeg('travel') ||
      c.includes('লাইফস্টাইল') || c.includes('স্বাস্থ্য') || c.includes('ভ্রমণ') || c.includes('lifestyle') || c.includes('health')) {
    return 'lifestyle';
  }
  if (hasSeg('bangladesh') || hasSeg('national') || hasSeg('country') || hasSeg('desh') || hasSeg('saradesh') ||
      c.includes('বাংলাদেশ') || c.includes('জাতীয়') || c.includes('সারাদেশ')) {
    return 'national';
  }
  return null;
}

const BN_PRE = '(?:^|[\\s,\x27‘"“(\\-–—])';
const BN_POST = '(?=$|[\\s,\x27’"”.,।৷!?;:)\\-–—])';

function matchCategoryByText(rawText) {
  const text = normalizeBn(rawText).toLowerCase();
  if (!text) return null;

  // Use Bangla word boundaries for short terms so e.g. 'স্লোগানে' / 'বাগান' never match 'গান'
  if (new RegExp(`মতামত|সম্পাদকীয়|কলাম|বিশ্লেষণ|প্রবন্ধ|\\bopinion\\b|\\beditorial\\b|\\bcolumn\\b`).test(text)) return 'opinion';
  const isNonJobContext = /চাকরিজীবী|চাকরিচ্যুত|চাকরিবিধি|সাময়িক\s*বরখাস্ত|বরখাস্ত|প্রত্যাহার|অপসারণ|মানবপাচার|নিয়োগে?\s*অনিয়ম|নিয়োগ\s*বাতিল|অবৈধ\s*নিয়োগ|ভুয়া\s*নিয়োগ|নিয়োগ\s*বাণিজ্য|নিয়োগ\s*দুর্নীতি|সচিব\s*নিয়োগ|ভারপ্রাপ্ত\s*সচিব|উপদেষ্টা\s*নিয়োগ|বিচারপতি\s*নিয়োগ|মহাপরিচালক\s*নিয়োগ|চেয়ারম্যান\s*নিয়োগ|অধ্যাপক\s*নিয়োগ|নিয়োগ\s*দিতে\s*দাবি|রাজনীতিতে\s*নিষেধাজ্ঞা/.test(text);
  const isStrongJob = !isNonJobContext && new RegExp(`নিয়োগ\s*বিজ্ঞপ্তি|জব\s*সার্কুলার|চাকরির\s*খবর|চাকরির\s*সুযোগ|জব\s*ফেস্ট|শূন্যপদ|পদসংখ্যা|ক্যারিয়ার|মৌখিক\s*পরীক্ষা|লিখিত\s*পরীক্ষার\s*সময়সূচি|${BN_PRE}চাকরি(?:র|তে)?${BN_POST}|\bjob circular\b|\bjob fair\b|\bcareer\b|\bhiring\b|\bvacancy\b|\brecruitment\b`).test(text);
  const isNiyogCircular = !isNonJobContext && new RegExp(`${BN_PRE}নিয়োগ(?:টি|ের|ে)?${BN_POST}`).test(text) && /পদে|জন|গ্রেড|বিজ্ঞপ্তি|আবেদন|বেতন|কর্মস্থল|বিসিএস|পরীক্ষা|সুযোগ/.test(text);
  if (isStrongJob || isNiyogCircular) return 'jobs';
  if (new RegExp(`ক্রিকেট|ফুটবল|সাকিব|লিটন|মিরাজ|বিশ্বকাপ|টুর্নামেন্ট|টেস্ট ম্যাচ|ওয়ানডে|টি-টোয়েন্টি|আইপিএল|বিপিএল|ফিফটি|${BN_PRE}খেলা(?:টি|র|য়)?${BN_POST}|\\bcricket\\b|\\bfootball\\b|\\bsports\\b|\\bmatch\\b`).test(text)) return 'sports';
  if (new RegExp(`প্রযুক্তি|কৃত্রিম বুদ্ধিমত্তা|স্মার্টফোন|ইন্টারনেট|সাইবার|হ্যাকার|সফটওয়্যার|${BN_PRE}(?:এআই|অ্যাপ|অ্যাপস)${BN_POST}|\\btech\\b|\\bsoftware\\b|\\bgoogle\\b|\\bapple\\b|\\bai\\b|\\bdigital\\b|\\bcyber\\b`).test(text)) return 'tech';
  if (new RegExp(`শিক্ষা|বিশ্ববিদ্যালয়|পরীক্ষা|এসএসসি|এইচএসসি|বিসিএস|ভর্তি|মাদরাসা|মাদ্রাসা|${BN_PRE}(?:স্কুল|কলেজ)(?:ের|ে|গুলো)?${BN_POST}|\\beducation\\b|\\buniversity\\b|\\bexam\\b`).test(text)) return 'education';
  if (new RegExp(`অর্থনীতি|শেয়ারবাজার|শেয়ার|ডলার|বাজেট|রপ্তানি|আমদানি|মুদ্রাস্ফীতি|পুঁজিবাজার|খেলাপি ঋণ|${BN_PRE}(?:ব্যাংক(?:ের|ে|টি|গুলো)?|ব্যবসা(?:র|য়|য়ী|বাণিজ্য)?)${BN_POST}|\\beconomy\\b|\\bbank\\b|\\bbusiness\\b|\\binflation\\b`).test(text)) return 'economy';
  if (new RegExp(`নির্বাচন|রাজনীতি|সংসদ|বিএনপি|আওয়ামী|আ\\.লীগ|জামায়াত|এনসিপি|জাতীয় পার্টি|মন্ত্রণালয়|দলীয়|সর্বদলীয়|${BN_PRE}স্লোগান(?:ে|ের)?${BN_POST}|\\bpolitics\\b|\\belection\\b|\\bparliament\\b`).test(text)) return 'politics';
  if (new RegExp(`আন্তর্জাতিক|যুক্তরাষ্ট্র|চীন|রাশিয়া|ইউক্রেন|গাজা|ফিলিস্তিন|ইসরায়েল|ইরান|মধ্যপ্রাচ্য|কিউবা|ট্রাম্প|${BN_PRE}ভারত(?:ের|ে|কে|ীয়)?${BN_POST}|\\bworld\\b|\\binternational\\b|\\busa\\b`).test(text)) return 'international';
  if (new RegExp(`বিনোদন|সিনেমা|অভিনয়|অভিনেতা|অভিনেত্রী|ওয়েবফিল্ম|চলচ্চিত্র|ওটিটি|শোবিজ|কনসার্ট|গীতিকার|${BN_PRE}গান(?:টি|ের|ে|ও)?${BN_POST}|\\bentertainment\\b|\\bmovie\\b|\\bfilm\\b|\\bmusic\\b`).test(text)) return 'entertainment';
  if (new RegExp(`স্বাস্থ্য(?!মন্ত্রী|প্রতিমন্ত্রী|মন্ত্রণালয়|সচিব|খাতে|খাত)|ডেঙ্গু|রেসিপি|ভ্রমণ|লাইফস্টাইল|ফ্যাশন|পুষ্টি|রূপচর্চা|\\bhealth\\b|\\blifestyle\\b|\\btravel\\b`).test(text)) return 'lifestyle';
  return null;
}

function classifyCategory(title, summary, cats, url, forcedCategory) {
  if (forcedCategory && CATEGORY_LABELS[forcedCategory]) return forcedCategory;
  const fromPath = categoryFromUrlOrCats(url, cats);
  // Respect specific portal section paths (sports, politics, education, etc.)
  if (fromPath && fromPath !== 'national') return fromPath;
  // Title-first keyword matching avoids summary-word leaks (e.g. 'ব্যবসায়ীদের' in crime news)
  const fromTitle = matchCategoryByText(title);
  if (fromTitle) return fromTitle;
  // For generic /bangladesh/ or slug-less URLs, only check strong topic categories on title+summary
  if (fromPath === 'national') {
    const u = String(url || '').toLowerCase();
    // Keep explicit /bangladesh/ or /national/ stories unless title strongly signaled a topic above
    if (u.includes('/bangladesh/') || u.includes('/national/') || u.includes('/country/') || u.includes('/saradesh/')) {
      return 'national';
    }
  }
  const fromBoth = matchCategoryByText(`${title} ${summary}`);
  if (fromBoth === 'jobs') return 'national';
  return fromBoth || 'national';
}

function normalizeTitleTokens(title) {
  const stop = new Set(['ও', 'এবং', 'করে', 'করা', 'হবে', 'হয়ে', 'থেকে', 'নিয়ে', 'জন্য', 'দিয়ে', 'এক', 'এই', 'সেই', 'তাঁর', 'তার', 'আর', 'বলে', 'জানিয়েছে', 'the', 'and', 'for', 'with', 'from', 'that', 'this']);
  return new Set(
    normalizeBn(title)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stop.has(w))
  );
}

function isDuplicateTitle(a, b) {
  if (!a.size || !b.size) return false;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  if (union === 0) return false;
  return inter / union >= 0.62;
}

function stableId(portalId, url) {
  return `${portalId}_${crypto.createHash('sha1').update(url).digest('hex').slice(0, 12)}`;
}

async function fetchText(url, timeoutMs = 9500, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal, redirect: 'follow' });
      if (res.status === 403 || res.status === 429 || res.status === 503) {
        blockedUrls.add(url);
        return null;
      }
      if (!res.ok) return null;
      const text = await res.text();
      if (isCloudflareBlockPage(text)) {
        blockedUrls.add(url);
        return null;
      }
      blockedUrls.delete(url);
      return text;
    } catch {
      if (attempt >= retries) return null;
      await new Promise((r) => setTimeout(r, 350));
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function fetchHeadMeta(url, timeoutMs = 6000) {
  const html = await fetchText(url, timeoutMs);
  if (!html) return { meta: null, html: null };
  const $ = cheerio.load(html);
  const ogImg =
    $('meta[property="og:image"]').attr('content') ||
    $('meta[name="twitter:image"]').attr('content') ||
    $('meta[property="og:image:secure_url"]').attr('content') ||
    null;
  const rawOgTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('title').first().text() ||
    '';
  const rawOgDesc =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    $('meta[name="twitter:description"]').attr('content') ||
    '';
  const ogTitle = rawOgTitle ? stripHtml(rawOgTitle) : null;
  const ogDesc = rawOgDesc ? stripHtml(rawOgDesc) : null;

  let pubDate =
    $('meta[property="article:published_time"]').attr('content') ||
    $('meta[name="publish-date"]').attr('content') ||
    $('meta[name="pubdate"]').attr('content') ||
    $('meta[itemprop="datePublished"]').attr('content') ||
    $('time[datetime]').first().attr('datetime') ||
    null;

  if (!pubDate) {
    $('script[type="application/ld+json"]').each((_, el) => {
      if (pubDate) return;
      const raw = $(el).text() || '';
      const m = raw.match(/"datePublished"\s*:\s*"([^"]+)"/);
      if (m && m[1]) pubDate = m[1];
    });
  }

  return {
    meta: { ogImg, ogTitle, ogDesc, pubDate },
    html,
  };
}

function extractFullParagraphs(html, title, maxParas = 24, maxChars = 4800) {
  if (!html) return [];
  const $ = cheerio.load(html);
  $(
    'script, style, nav, header, footer, aside, form, noscript, ' +
    '[class*="also-read"], [class*="read-more"], [class*="related-news"], ' +
    '[class*="related-stories"], [class*="more-news"], [class*="advertisement"], ' +
    '[class*="breadcrumb"], [class*="social-share"], ' +
    '.DDetMoreRead, .DDetMoreReadList, .latest-content-tab-block, ' +
    '.featured-cat-content-tab-block, .MostRead-content-tab-block, ' +
    '.DCatLatestContent, .LatestNewsList'
  ).remove();
  const normTitle = cleanSpaces(title).toLowerCase();
  const selectors = [
    '.DDetailsBody p',
    'article [itemprop="articleBody"] p',
    '[itemprop="articleBody"] p',
    '.story-element-text p',
    '.details-text p',
    '.news-details p',
    '#article-body p',
    '.article_body p',
    '.article-body p',
    '.c-entry-content p',
    '.entry-content p',
    '.post-content p',
    '.article-copy p',
    '.text-copy p',
    'article p',
    '.content p',
    'p',
  ];
  for (const sel of selectors) {
    const found = [];
    const seen = new Set();
    let totalChars = 0;
    $(sel).each((_, el) => {
      if (found.length >= maxParas || totalChars >= maxChars) return;
      const p = cleanSpaces($(el).text().replace(/\u00A0/g, ' ').replace(/&nbsp;/gi, ' '));
      if (p.length < 35 || p.includes('\uFFFD') || isJunkParagraph(p)) return;
      const low = p.toLowerCase();
      if (low === normTitle || seen.has(low)) return;
      seen.add(low);
      found.push(p);
      totalChars += p.length;
    });
    if (found.length >= 2) return found;
    if (found.length === 1 && sel === 'p') return found;
  }
  return [];
}

function extractFirstValidParagraph(html, title) {
  const paras = extractFullParagraphs(html, title, 3, 900);
  return paras[0] || '';
}

function extractImgFromEl($el, baseUrl) {
  if (!$el || !$el.length) return null;
  const cands = [
    $el.attr('data-src'),
    $el.attr('data-original'),
    $el.attr('data-lazy-src'),
    $el.attr('src'),
  ];
  for (const rawSet of [$el.attr('data-srcset'), $el.attr('srcset')]) {
    if (rawSet && rawSet.trim()) {
      cands.push(rawSet.split(',')[0].trim().split(/\s+/)[0]);
    }
  }
  for (const raw of cands) {
    const norm = upgradeImageUrl(normalizeUrl(raw, baseUrl));
    if (norm && !isBadImageUrl(norm)) return norm;
  }
  return null;
}

async function runWithConcurrency(items, maxConcurrent, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const idx = next++;
      if (idx >= items.length) break;
      results[idx] = await fn(items[idx]);
    }
  }
  const n = Math.min(items.length, maxConcurrent);
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}

async function fetchWordPressCandidates(portal, url) {
  const txt = await fetchText(url, 8000);
  if (!txt) return [];
  try {
    const posts = JSON.parse(txt);
    if (!Array.isArray(posts)) return [];
    const out = [];
    for (const post of posts.slice(0, 14)) {
      const link = normalizeUrl(post.link, url);
      if (!link || isMediaUrl(link)) continue;
      const title = cleanTitle(post.title?.rendered || '', portal);
      if (title.length < 8) continue;
      const excerpt = stripHtml(post.excerpt?.rendered || '');
      const wpParas = extractFullParagraphs(post.content?.rendered || '', title);
      const contentLead = wpParas[0] || '';
      const img = upgradeImageUrl(normalizeUrl(
        post._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
        link
      ));
      const pubRaw = post.date_gmt ? `${post.date_gmt}Z` : post.date;
      const parsedPub = parseFlexibleDate(pubRaw);
      out.push({
        portal,
        title,
        url: link,
        rawImageUrl: isBadImageUrl(img) ? null : img,
        snippet: excerpt.length >= 24 ? excerpt : contentLead,
        publishedAt: parsedPub ? clampIsoDate(parsedPub.toISOString()) : new Date().toISOString(),
        hasExplicitDate: Boolean(parsedPub),
        cats: (post._embedded?.['wp:term']?.[0] || []).map((t) => t?.name || '').filter(Boolean),
        paragraphs: wpParas,
        forcedCategory: null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchRssCandidates(portal, rssUrl, { limit = 16, forcedCategory = null, itemFilter = null } = {}) {
  const xmlText = await fetchText(rssUrl, 8500);
  if (!xmlText || !xmlText.includes('<')) return [];
  try {
    const $ = cheerio.load(xmlText, { xmlMode: true });
    const out = [];
    const items = $('item').toArray();
    for (const el of items) {
      if (out.length >= limit) break;
      const $it = $(el);
      const link = normalizeUrl($it.find('link').first().text().trim(), rssUrl);
      if (!link || isMediaUrl(link)) continue;
      const title = cleanTitle($it.find('title').first().text(), portal);
      if (title.length < 8) continue;
      if (itemFilter && !itemFilter({ title, link, $it })) continue;
      const encoded = $it.find('content\\:encoded, encoded').first().text() || '';
      const desc = $it.find('description').first().text() || '';
      const rawContent = encoded || desc;
      const snippet = stripHtml(desc || encoded);
      let paragraphs = rawContent.length > 200 ? extractFullParagraphs(rawContent, title, 12, 3200) : [];
      if (paragraphs.length < 2 && encoded && desc && desc.length > 200) {
        const descParas = extractFullParagraphs(desc, title, 12, 3200);
        if (descParas.length > paragraphs.length) paragraphs = descParas;
      }
      const encEl = $it.find('enclosure').filter((_, e) => {
        const type = ($(e).attr('type') || '').toLowerCase();
        const url = $(e).attr('url') || '';
        return Boolean(url) && (!type || type.startsWith('image/'));
      }).first();
      const enclosure = encEl.attr('url');
      let mediaThumb = $it.find('media\\:thumbnail, thumbnail').first().attr('url');
      if (!mediaThumb) {
        $it.find('media\\:content, content').each((_, e) => {
          if (mediaThumb) return;
          const u = $(e).attr('url');
          const m = ($(e).attr('medium') || '').toLowerCase();
          const t = ($(e).attr('type') || '').toLowerCase();
          if (u && (!m || m === 'image') && (!t || t.startsWith('image/'))) {
            mediaThumb = u;
          }
        });
      }
      let img = upgradeImageUrl(normalizeUrl(mediaThumb || enclosure, link));
      if (isBadImageUrl(img) && (encoded || desc)) {
        const $c = cheerio.load(`${encoded}\n${desc}`);
        img = extractImgFromEl($c('img').first(), link);
      }
      const pubRaw =
        $it.find('pubDate').first().text().trim() ||
        $it.find('dc\\:date, date').first().text().trim();
      const parsedPub = parseFlexibleDate(pubRaw);
      const cats = $it
        .find('category')
        .toArray()
        .map((c) => $(c).text().trim())
        .filter(Boolean);
      out.push({
        portal,
        title,
        url: link,
        rawImageUrl: isBadImageUrl(img) ? null : img,
        snippet: snippet.length >= 24 ? snippet : '',
        paragraphs,
        publishedAt: parsedPub ? clampIsoDate(parsedPub.toISOString()) : new Date().toISOString(),
        hasExplicitDate: Boolean(parsedPub),
        cats,
        forcedCategory,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchProthomAloChakriCandidates(portal, limit = 15) {
  const apiUrl = `https://www.prothomalo.com/api/v1/collections/home-chakri?item-type=story&limit=${limit}`;
  const txt = await fetchText(apiUrl, 8500);
  if (!txt) return [];
  try {
    const json = JSON.parse(txt);
    const items = Array.isArray(json?.items) ? json.items : [];
    const out = [];
    for (const entry of items) {
      if (out.length >= limit) break;
      const s = entry?.type === 'story' ? entry.story : null;
      if (!s) continue;
      const rawUrl = s.url || (s.slug ? `https://www.prothomalo.com/${String(s.slug).replace(/^\/+/, '')}` : '');
      const link = normalizeUrl(rawUrl, 'https://www.prothomalo.com/');
      if (!link || isMediaUrl(link)) continue;
      const title = cleanTitle(s.headline || '', portal);
      if (title.length < 8) continue;
      const heroKey = String(s['hero-image-s3-key'] || '').trim().replace(/^\/+/, '');
      const rawImg = heroKey ? `https://media.prothomalo.com/${heroKey}?w=640` : null;
      const paragraphs = [];
      for (const card of (Array.isArray(s.cards) ? s.cards : [])) {
        for (const el of (Array.isArray(card?.['story-elements']) ? card['story-elements'] : [])) {
          if (el?.type === 'text' && el.text) {
            const p = stripHtml(el.text);
            if (p.length >= 30 && !isJunkParagraph(p) && p.toLowerCase() !== title.toLowerCase()) {
              paragraphs.push(p);
            }
          }
        }
      }
      const rawSum = stripHtml(s.summary || s.subheadline || '');
      const snippet = rawSum.length >= 24 && !isJunkParagraph(rawSum) ? rawSum : (paragraphs[0] || '');
      const pubMs = Number(s['published-at'] || s['first-published-at'] || 0);
      const parsedPub = pubMs > 0 ? new Date(pubMs) : null;
      out.push({
        portal,
        title,
        url: link,
        rawImageUrl: rawImg && !isBadImageUrl(rawImg) ? rawImg : null,
        snippet,
        paragraphs: paragraphs.slice(0, 24),
        publishedAt: parsedPub && !Number.isNaN(parsedPub.getTime()) ? clampIsoDate(parsedPub.toISOString()) : new Date().toISOString(),
        hasExplicitDate: Boolean(parsedPub && !Number.isNaN(parsedPub.getTime())),
        cats: ['chakri', 'jobs'],
        forcedCategory: 'jobs',
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchJagonewsJobsCandidates(portal, limit = 10) {
  return fetchRssCandidates(portal, portal.src, {
    limit,
    forcedCategory: 'jobs',
    itemFilter: ({ title, link, $it }) => {
      const cat = normalizeBn($it.find('category').text() || '').toLowerCase();
      const text = normalizeBn(`${title} ${link} ${cat}`).toLowerCase();
      if (link.includes('/jago-jobs/') || cat.includes('jago-jobs')) return true;
      if (/নিয়োগে?\s*অনিয়ম|নিয়োগ\s*বাতিল|অবৈধ\s*নিয়োগ|সচিব\s*নিয়োগ|ভারপ্রাপ্ত\s*সচিব/.test(text)) return false;
      return /নিয়োগ বিজ্ঞপ্তি|জব সার্কুলার|চাকরির সুযোগ|চাকরির খবর|শূন্যপদ/.test(text);
    },
  });
}

async function fetchHtmlCandidates(portal, listUrl, { patternOverride = null, forcedCategory = null, limit = 12 } = {}) {
  const html = await fetchText(listUrl, 8500);
  if (!html) return [];
  const pattern = patternOverride || HTML_LINK_PATTERNS[portal.id];
  if (!pattern) return [];
  const $ = cheerio.load(html);
  const seen = new Set();
  const out = [];

  $('a[href]').each((_, el) => {
    if (out.length >= limit) return;
    const $a = $(el);
    const href = ($a.attr('href') || '').trim();
    if (!href) return;
    const full = normalizeUrl(href, listUrl);
    if (!full || isMediaUrl(full) || isIndexOrHomepageUrl(full)) return;
    if (!pattern.test(href) && !pattern.test(full)) return;
    if (seen.has(full)) return;

    let rawTitle =
      $a.find('h1, h2, h3, h4, .title, .headline').first().text() ||
      $a.attr('title') ||
      $a.text() ||
      '';
    const title = cleanTitle(rawTitle, portal);
    if (title.length < 12) return;

    const $card = $a.closest('article, .card, .news-item, .story, li');
    const $imgScope = $card.length ? $card : $a.parent();
    const img =
      extractImgFromEl($a.find('img').first(), full) ||
      extractImgFromEl($imgScope.find('img').first(), full);
    const inlineDesc = $card.length && $card.find('a[href]').length <= 3
      ? stripHtml(
          $card.find('p, .summary, .excerpt, .description, .intro').first().text() || ''
        )
      : '';
    const validInline =
      inlineDesc.length >= 24 &&
      !inlineDesc.includes('\uFFFD') &&
      !isJunkParagraph(inlineDesc) &&
      inlineDesc.toLowerCase() !== title.toLowerCase()
        ? inlineDesc
        : '';

    seen.add(full);
    out.push({
      portal,
      title,
      url: full,
      rawImageUrl: img,
      snippet: validInline,
      publishedAt: new Date().toISOString(),
      hasExplicitDate: false,
      cats: [],
      forcedCategory,
    });
  });

  // Wipe any snippet repeated across 2+ distinct URLs on the same listing page
  const snippetCounts = new Map();
  for (const item of out) {
    if (item.snippet) {
      snippetCounts.set(item.snippet, (snippetCounts.get(item.snippet) || 0) + 1);
    }
  }
  for (const item of out) {
    if (item.snippet && snippetCounts.get(item.snippet) >= 2) {
      item.snippet = '';
    }
  }

  return out;
}

async function loadPreviousFirstSeen() {
  const map = {};
  try {
    const raw = await fs.readFile(FIRST_SEEN_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v) map[k] = v;
      }
    }
  } catch {
    // ignore missing file on first run
  }
  const prevUrl = (process.env.FEED_PREVIOUS_URL || '').trim();
  if (prevUrl && isSafeUrl(prevUrl)) {
    try {
      const txt = await fetchText(prevUrl, 6000);
      if (txt) {
        const data = JSON.parse(txt);
        const list = Array.isArray(data.articles) ? data.articles : [];
        for (const a of list) {
          if (a?.url && a?.publishedAt && !map[a.url]) {
            map[a.url] = a.publishedAt;
          }
        }
      }
    } catch {
      // ignore if previous live feed unavailable
    }
  }
  return map;
}

async function main() {
  const startedAt = Date.now();
  const firstSeen = await loadPreviousFirstSeen();

  const tasks = [];
  for (const portal of PORTALS) {
    tasks.push(async () => {
      const src = portal.src;
      if (src.includes('/wp-json/')) return fetchWordPressCandidates(portal, src);
      if (src.endsWith('.xml') || src.includes('/feed') || src.includes('rss')) {
        const rss = await fetchRssCandidates(portal, src);
        if (rss.length > 0) return rss;
      }
      return fetchHtmlCandidates(portal, src);
    });
  }
  const paPortal = PORTAL_BY_ID['prothomalo'];
  if (paPortal) {
    tasks.push(() => fetchProthomAloChakriCandidates(paPortal, 15));
  }
  for (const jp of EXTRA_JOB_PORTALS) {
    if (jp.id === 'jagonews24') {
      tasks.push(() => fetchJagonewsJobsCandidates(jp, 10));
    }
  }
  for (const gp of GAMING_PORTALS) {
    tasks.push(() => fetchRssCandidates(gp, gp.src, { limit: gp.limit || 6, forcedCategory: 'games' }));
  }
  for (const cfg of SECTION_CONFIGS) {
    const portal = PORTAL_BY_ID[cfg.portalId];
    if (!portal) continue;
    tasks.push(() =>
      fetchHtmlCandidates(portal, cfg.url, {
        patternOverride: cfg.pattern,
        forcedCategory: cfg.category,
        limit: cfg.limit,
      })
    );
  }

  const candidateLists = await runWithConcurrency(tasks, 10, (fn) => fn());

  // Interleave fairly across all portals and section feeds
  const interleaved = [];
  const seenUrls = new Set();
  for (let round = 0; round < 16; round++) {
    for (const list of candidateLists) {
      if (round < list.length && seenUrls.add(list[round].url)) {
        interleaved.push(list[round]);
      }
    }
  }

  // Enrich candidates so EVERY published article in feed.json has:
  // 1) valid non-logo thumbnail image
  // 2) genuine 2-line description (NEVER title fallback / placeholder)
  const enrichedList = await runWithConcurrency(interleaved.slice(0, 420), 16, async (c) => {
    if (blockedUrls.has(c.url) || isPhotoGalleryTitle(c.title)) return null;
    let { title, rawImageUrl: imageUrl, snippet, publishedAt, hasExplicitDate } = c;
    let paragraphs = Array.isArray(c.paragraphs) ? c.paragraphs.slice(0, 24) : [];
    imageUrl = upgradeImageUrl(imageUrl);
    let snippetTruncated = looksTruncatedSnippet(snippet);
    let needDesc = !hasRealSummary(title, snippet) || isJunkParagraph(snippet) || snippet.includes('\uFFFD') || snippetTruncated;
    let needImg = isBadImageUrl(imageUrl);
    let needBody = paragraphs.length < 2;

    if (needDesc || needImg || !hasExplicitDate || needBody) {
      const { meta, html } = await fetchHeadMeta(c.url, 7500);
      if (meta) {
        if (needImg) {
          const normImg = upgradeImageUrl(normalizeUrl(meta.ogImg, c.url));
          if (normImg && !isBadImageUrl(normImg)) {
            imageUrl = normImg;
            needImg = false;
          }
        }
        if (meta.ogTitle && cleanSpaces(meta.ogTitle).length >= 10) {
          title = cleanTitle(meta.ogTitle, c.portal);
        }
        if (needDesc && meta.ogDesc) {
          const desc = stripHtml(meta.ogDesc);
          if (hasRealSummary(title, desc) && !isJunkParagraph(desc)) {
            if (!looksTruncatedSnippet(desc) || !hasRealSummary(title, snippet) || snippet.includes('\uFFFD')) {
              snippet = desc;
              snippetTruncated = looksTruncatedSnippet(desc);
              needDesc = snippetTruncated;
            }
          }
        }
        if (meta.pubDate && parseFlexibleDate(meta.pubDate)) {
          publishedAt = clampIsoDate(meta.pubDate);
          hasExplicitDate = true;
        }
      }
      if (html) {
        const fullParas = extractFullParagraphs(html, title);
        if (fullParas.length > paragraphs.length) {
          paragraphs = fullParas;
        }
        const firstPara = paragraphs[0] || '';
        if (hasRealSummary(title, firstPara) && !isJunkParagraph(firstPara) && !firstPara.includes('\uFFFD')) {
          if (!looksTruncatedSnippet(firstPara) || needDesc || !hasRealSummary(title, snippet) || isJunkParagraph(snippet) || snippet.includes('\uFFFD')) {
            snippet = firstPara;
            needDesc = false;
          }
        }
      }
    }

    if (!hasExplicitDate && firstSeen[c.url]) {
      publishedAt = firstSeen[c.url];
    }
    if (!firstSeen[c.url]) firstSeen[c.url] = publishedAt;

    imageUrl = upgradeImageUrl(imageUrl);
    if (isBadImageUrl(imageUrl)) return null;

    if (isPhotoGalleryTitle(title) && paragraphs.length < 2) return null;
    const summary = makeSummary(snippet, title, 220);
    if (!hasRealSummary(title, summary) || isJunkParagraph(summary)) return null;

    const category = classifyCategory(title, summary, c.cats, c.url, c.forcedCategory);
    if (!isRecentEnoughForFeed(publishedAt, category)) return null;
    const bodyText = paragraphs.length > 0 ? paragraphs.join(' ') : summary;
    // Drop teaser-only cards that have < 2 paragraphs and only a short/truncated snippet
    // (common on gaming/blocked RSS feeds where on-device scraping also gets 403/Cloudflare).
    if (
      paragraphs.length < 2 &&
      (looksTruncatedSnippet(bodyText) || looksTruncatedSnippet(summary) || bodyText.length < 150)
    ) {
      return null;
    }
    const words = bodyText.split(/\s+/).filter(Boolean).length;
    const readTimeMinutes = Math.max(2, Math.min(10, Math.ceil(words / 160)));
    const ageMin = (Date.now() - new Date(publishedAt).getTime()) / 60000;

    return {
      id: stableId(c.portal.id, c.url),
      title,
      summary,
      url: c.url,
      imageUrl,
      portalId: c.portal.id,
      portalNameBn: c.portal.nameBn,
      portalNameEn: c.portal.nameEn,
      portalColor: c.portal.color,
      portalShortMark: c.portal.shortMark,
      category,
      categoryLabelBn: CATEGORY_LABELS[category] || 'Bangladesh',
      publishedAt,
      author: '',
      isBreaking: ageMin >= -5 && ageMin <= 120,
      readTimeMinutes,
      paragraphs,
      isOfflineSaved: false,
      savedAt: null,
      expiresAt: null,
    };
  });

  // Deduplicate by URL and Jaccard title similarity
  const articles = [];
  const verifiedUrls = new Set();
  const tokenList = [];

  for (const art of enrichedList) {
    if (!art) continue;
    if (verifiedUrls.has(art.url)) continue;
    const tokens = normalizeTitleTokens(art.title);
    let merged = false;
    for (let i = 0; i < articles.length; i++) {
      if (isDuplicateTitle(tokens, tokenList[i])) {
        if (art.summary.length > articles[i].summary.length) {
          verifiedUrls.delete(articles[i].url);
          verifiedUrls.add(art.url);
          articles[i] = art;
          tokenList[i] = tokens;
        }
        merged = true;
        break;
      }
    }
    if (!merged) {
      verifiedUrls.add(art.url);
      articles.push(art);
      tokenList.push(tokens);
    }
  }

  // Final safety net: reject identical summaries reused across unrelated articles
  const finalSumCounts = new Map();
  for (const a of articles) {
    const key = cleanSpaces(a.summary).toLowerCase();
    finalSumCounts.set(key, (finalSumCounts.get(key) || 0) + 1);
  }
  const uniqueArticles = articles.filter((a) => {
    const key = cleanSpaces(a.summary).toLowerCase();
    return finalSumCounts.get(key) === 1;
  });
  uniqueArticles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  const finalArticles = uniqueArticles.slice(0, 340);
  const portalCounts = {};
  const categoryCounts = {};
  for (const a of finalArticles) {
    portalCounts[a.portalId] = (portalCounts[a.portalId] || 0) + 1;
    categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1;
  }

  // Trim firstSeen map to max 600 newest entries
  const trimmedFirstSeen = {};
  const entries = Object.entries(firstSeen)
    .sort((a, b) => new Date(b[1]).getTime() - new Date(a[1]).getTime())
    .slice(0, 600);
  for (const [k, v] of entries) trimmedFirstSeen[k] = v;

  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.mkdir(STATE_DIR, { recursive: true });

  const nowIso = new Date().toISOString();
  const payload = {
    schemaVersion: 1,
    generatedAt: nowIso,
    dhakaDate: getDhakaDateKey(),
    total: finalArticles.length,
    portalCounts,
    categoryCounts,
    articles: finalArticles,
  };

  await fs.writeFile(path.join(DIST_DIR, 'feed.json'), JSON.stringify(payload), 'utf8');
  await fs.writeFile(FIRST_SEEN_PATH, JSON.stringify(trimmedFirstSeen, null, 2) + '\n', 'utf8');

  const statusHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>News 360X Feed Service</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#0c0d0e;color:#f3f4f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}
    .card{max-width:420px;width:100%;background:#16181a;border:1px solid #26292e;border-radius:16px;padding:24px;text-align:center}
    h1{font-size:20px;margin:0 0 8px}
    p{font-size:13.5px;color:#9ca3af;margin:6px 0}
    a{color:#34d399;text-decoration:none;font-weight:600}
  </style>
</head>
<body>
  <div class="card">
    <h1>News 360X Static Feed</h1>
    <p>Articles: <strong>${finalArticles.length}</strong></p>
    <p>Last updated (UTC): ${nowIso}</p>
    <p style="margin-top:16px"><a href="/feed.json">View feed.json</a></p>
  </div>
</body>
</html>`;
  await fs.writeFile(path.join(DIST_DIR, 'index.html'), statusHtml, 'utf8');

  // Copy _headers into dist/ for Cloudflare Pages CORS + cache headers
  try {
    await fs.copyFile(path.join(ROOT, '_headers'), path.join(DIST_DIR, '_headers'));
  } catch {
    // optional
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  const missingPortals = PORTALS.map((p) => p.id).filter((id) => !portalCounts[id]);
  const bdPresent = PORTALS.filter((p) => portalCounts[p.id]).length;
  const gamePresent = GAMING_PORTALS.filter((p) => portalCounts[p.id]).length;
  console.log(`Scraped ${finalArticles.length} verified articles (${bdPresent}/${PORTALS.length} BD portals, ${gamePresent}/${GAMING_PORTALS.length} gaming sources) in ${elapsed}s (blocked URLs: ${blockedUrls.size})`);
  console.log('Portals:', JSON.stringify(portalCounts));
  if (missingPortals.length > 0) {
    console.log('Missing portals (likely datacenter IP block or timeout):', missingPortals.join(', '));
  }
  console.log('Categories:', JSON.stringify(categoryCounts));
}

main().catch((err) => {
  console.error('Fatal scrape error:', err);
  process.exit(1);
});
