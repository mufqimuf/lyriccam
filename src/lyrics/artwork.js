// artwork.js — cover album dari iTunes Search API + warna rata-rata untuk tema.
// Semua kegagalan mengembalikan null (tidak pernah throw).

const CACHE_KEY = 'lyriccam:art:v1';
const CACHE_MAX = 60;

export function itunesUrl(artist, title) {
  const term = `${artist || ''} ${title || ''}`.trim();
  return `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`;
}

export function bigArt(url100) {
  return String(url100 || '').replace('100x100bb', '600x600bb');
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

function writeCache(map) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}

function rememberUrl(key, url) {
  const map = readCache();
  delete map[key];
  map[key] = url; // kunci terbaru di akhir (urutan insert)
  const keys = Object.keys(map);
  while (keys.length > CACHE_MAX) delete map[keys.shift()];
  writeCache(map);
}

function averageColor(image) {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, 1, 1);
  const [r0, g0, b0] = ctx.getImageData(0, 0, 1, 1).data;
  let r = r0, g = g0, b = b0;
  const m = Math.max(r, g, b);
  if (m > 150) {
    const k = 150 / m;
    r = Math.round(r * k);
    g = Math.round(g * k);
    b = Math.round(b * k);
  }
  return `rgb(${r},${g},${b})`;
}

export async function fetchArtwork(artist, title) {
  try {
    const key = `${artist || ''}|${title || ''}`;
    const cache = readCache();
    let url100 = cache[key];
    if (!url100) {
      const res = await fetch(itunesUrl(artist, title));
      if (!res.ok) return null;
      const json = await res.json();
      url100 = json && json.results && json.results[0] && json.results[0].artworkUrl100;
      if (!url100) return null;
      rememberUrl(key, url100);
    }
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = bigArt(url100);
    await image.decode();
    const color = averageColor(image);
    return { image, color };
  } catch {
    return null;
  }
}
