// lrclib.js — LRCLIB client: cache localStorage + fallback chain
// /api/get -> /api/search -> lyrics.ovh
// Respect 429 Retry-After, header X-User-Agent wajib.

import { t } from '../i18n.js';

const UA = 'LyricCam/0.1 (personal demo, vanilla JS)';
const LS_KEY = 'lyriccam:cache:v1';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

function cacheRead() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
  catch { return {}; }
}
function cacheWrite(cache) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(cache)); } catch { /* quota */ }
}
export function cacheGet(key) {
  const entry = cacheRead()[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) return null;
  return entry.value;
}
export function cacheSet(key, value) {
  const cache = cacheRead();
  cache[key] = { ts: Date.now(), value };
  // evict paling tua kalau >60 entri
  const keys = Object.keys(cache);
  if (keys.length > 60) {
    keys.sort((a, b) => cache[a].ts - cache[b].ts);
    for (const k of keys.slice(0, keys.length - 60)) delete cache[k];
  }
  cacheWrite(cache);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { tries = 3 } = {}) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    let res;
    try {
      res = await fetch(url, { headers: { 'X-User-Agent': UA } });
    } catch (e) {
      lastErr = new Error(`network: ${e.message}`);
      await sleep(800 * (i + 1));
      continue;
    }
    if (res.status === 429) {
      const ra = parseFloat(res.headers.get('Retry-After')) || 5;
      lastErr = new Error(`rate-limited (429), retry in ${ra}s`);
      await sleep(ra * 1000);
      continue;
    }
    if (!res.ok) {
      // 404 = tidak ada hasil; langsung balikan null, jangan retry
      return res.status === 404 ? null : null;
    }
    return await res.json();
  }
  throw lastErr;
}

// Step 1: /api/get — paling akurat (duration ±2s)
async function lrclibGet(artist, title, album, duration) {
  const p = new URLSearchParams({ track_name: title, artist_name: artist });
  if (album) p.set('album_name', album);
  if (duration) p.set('duration', String(Math.round(duration)));
  return fetchJson(`https://lrclib.net/api/get?${p}`);
}

// Step 2: /api/search — fuzzy, ambil kandidat terbaik (synced > duration match)
async function lrclibSearch(artist, title) {
  const q = `${artist} ${title}`.trim();
  const results = await fetchJson(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
  if (!Array.isArray(results) || !results.length) return null;
  const scored = results
    .map((r) => ({
      r,
      score: (r.syncedLyrics ? 2 : 0) + (r.plainLyrics ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  return scored[0].r;
}

// Tanpa artis (mis. judul dari Discord): cari dengan judul saja.
// Kalau durasi diketahui: ambil hasil yang durasinya dalam 5 detik. Kalau tidak, hanya hasil
// dengan trackName sama persis (tanpa memedulikan huruf besar/kecil). Kalau tidak ada, null.
async function lrclibSearchByTitle(title, duration) {
  const want = String(title || '').trim();
  const results = await fetchJson(`https://lrclib.net/api/search?q=${encodeURIComponent(want)}`);
  if (!Array.isArray(results) || !results.length) return null;
  let pool;
  if (duration) {
    pool = results.filter((r) => Number.isFinite(Number(r.duration))
      && Math.abs(Number(r.duration) - duration) <= 5);
  } else {
    const lower = want.toLowerCase();
    pool = results.filter((r) => String(r.trackName || '').trim().toLowerCase() === lower);
  }
  if (!pool.length) return null;
  const scored = pool
    .map((r) => ({ r, score: (r.syncedLyrics ? 2 : 0) + (r.plainLyrics ? 1 : 0) }))
    .sort((a, b) => b.score - a.score);
  return scored[0].r;
}

// Step 3: lyrics.ovh — plain only, timeout 8s
async function lyricsOvh(artist, title) {
  const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    const j = await res.json();
    return j && j.lyrics ? { plainLyrics: j.lyrics, source: 'lyrics.ovh' } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export function cacheKey(artist, title, album, duration) {
  return `${artist.toLowerCase().trim()}|${title.toLowerCase().trim()}|${album || ''}|${duration || ''}`;
}

/**
 * Fallback chain utama. Return:
 * { lines: [{time|null, text}], source: 'lrclib-get'|'lrclib-search'|'lyrics.ovh'|'cache',
 *   synced: bool, instrumental: bool, track: {...} }
 * Throws kalau semua gagal.
 */
export async function fetchLyrics({ artist = '', title, album = '', duration = null }) {
  const hasArtist = String(artist || '').trim() !== '';
  if (!title || !String(title).trim()) throw new Error('judul wajib');

  const key = cacheKey(artist || '', title, album, duration);
  const hit = cacheGet(key);
  if (hit) return { ...hit, source: 'cache' };

  const steps = hasArtist
    ? [
      ['lrclib-get', () => lrclibGet(artist, title, album, duration)],
      ['lrclib-search', () => lrclibSearch(artist, title)],
      ['lyrics.ovh', () => lyricsOvh(artist, title)],
    ]
    : [
      ['lrclib-search', () => lrclibSearchByTitle(title, duration)],
    ];

  let lastErr = null;
  for (const [name, fn] of steps) {
    let track;
    try {
      track = await fn();
    } catch (e) {
      lastErr = e;
      continue; // coba step berikutnya
    }
    if (!track) continue;
    if (track.instrumental) {
      const out = { lines: [], source: name, synced: false, instrumental: true, track };
      cacheSet(key, out);
      return out;
    }
    const lrc = track.syncedLyrics || '';
    const plain = track.plainLyrics || track.lyrics || '';
    if (!lrc && !plain) continue;

    const out = {
      lines: lrc ? null : plain.split(/\r\n|\r|\n/).map((t) => ({ time: null, text: t })),
      rawLrc: lrc || null,
      source: name,
      synced: Boolean(lrc),
      instrumental: false,
      track,
    };
    cacheSet(key, out);
    return out;
  }
  throw lastErr || new Error(t('err.noLyrics'));
}
