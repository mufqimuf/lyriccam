// Tes jaringan: memanggil LRCLIB asli. Dipisah dari tes offline (npm test).
// Jalankan: npm run test:live
// Exit code 1 hanya kalau layanannya menjawab normal tapi hasilnya salah.
// Kalau layanannya mati, lambat, atau membatasi permintaan, tes dilewati dengan peringatan.

import { fetchLyrics } from '../src/lyrics/lrclib.js';
import { parseLrc } from '../src/lyrics/lrcParser.js';

// Catat gangguan dari sisi layanan. 400 dan 404 tidak termasuk: itu bisa berarti permintaan kita yang salah.
const trouble = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const { host } = new URL(url);
  try {
    const res = await realFetch(url, { signal: AbortSignal.timeout(15000), ...opts });
    if (host === 'lrclib.net' && (res.status >= 500 || [403, 408, 429].includes(res.status))) {
      trouble.push(`${host}: HTTP ${res.status}`);
    }
    return res;
  } catch (e) {
    if (host === 'lrclib.net') trouble.push(`${host}: ${e.cause?.code || e.message}`);
    throw e;
  }
};

const failures = [];
const check = (cond, msg) => {
  console.log(`${cond ? 'ok' : 'not ok'}: ${msg}`);
  if (!cond) failures.push(msg);
};

try {
  const res = await fetchLyrics({ artist: 'Coldplay', title: 'Fix You', duration: 295 });
  console.log('live fetch source:', res.source, '| synced:', res.synced, '| instrumental:', res.instrumental);
  check(res.synced, 'live LRCLIB returned synced lyrics');
  const count = parseLrc(res.rawLrc || '').length;
  check(count > 20, `live LRC parsed to ${count} lines`);
} catch (e) {
  check(false, `live fetch threw: ${e.message}`);
}

// Artis dan judul palsu: tidak ada hasil, jadi harus error yang rapi.
try {
  await fetchLyrics({ artist: 'Zzqx NoArtist', title: 'NoTrack99' });
  check(false, 'no-results throws');
} catch (e) {
  check(true, 'no-results throws cleanly: ' + e.message);
}

if (failures.length && trouble.length) {
  const msg = `Live test skipped, LRCLIB is not reachable or not healthy (${[...new Set(trouble)].join(', ')})`;
  console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `SKIPPED: ${msg}`);
} else if (failures.length) {
  console.error('FAIL:', failures.join('; '));
  process.exitCode = 1;
} else {
  console.log('LIVE DONE');
}
