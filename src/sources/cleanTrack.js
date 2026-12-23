// cleanTrack.js - pure helpers: nama aplikasi pemutar + pembersihan judul/artis dari media session.
// Tanpa DOM, tanpa dependensi. Dipakai oleh bridge.js dan diuji di sources.test.mjs.

const BROWSER_LABELS = ['Edge', 'Chrome', 'Firefox', 'Brave', 'Opera'];

// Bagian dalam kurung yang dianggap "sampah" (video resmi, kualitas, dll.).
const NOISE_IN_BRACKETS = /official|video|audio|lyric|visuali[sz]er|\bmv\b|\bhd\b|4k|remaster|color coded|explicit/i;

const DASH_SEP = /\s+(?:-|\u2013|\u2014|~)\s+/;

export function appLabel(app) {
  const a = String(app || '');
  if (/^discord$/i.test(a)) return 'Discord';
  if (/spotify/i.test(a)) return 'Spotify';
  if (/msedge|edge/i.test(a)) return 'Edge';
  if (/chrome/i.test(a)) return 'Chrome';
  if (/firefox/i.test(a)) return 'Firefox';
  if (/brave/i.test(a)) return 'Brave';
  if (/opera/i.test(a)) return 'Opera';
  return a || 'pemutar';
}

export function isBrowserApp(app) {
  return BROWSER_LABELS.includes(appLabel(app));
}

// Sumber yang judulnya bisa berisi "Artis - Judul": browser, dan Discord (bot musik).
export function isTitleOnlyApp(app) {
  return isBrowserApp(app) || appLabel(app) === 'Discord';
}

export function cleanTrack({ title = '', artist = '', app = '' } = {}) {
  let t = String(title || '').trim();
  const givenArtist = String(artist || '').trim();
  let a = givenArtist;

  // 1. Buang bagian dalam ( ) / [ ] yang berisi kata "sampah".
  t = t.replace(/\s*[(\[][^()\[\]]*[)\]]/g, (m) => {
    const inner = m.replace(/^\s*[(\[]|[)\]]$/g, '');
    return NOISE_IN_BRACKETS.test(inner) ? '' : m;
  });

  // 2. Buang semua setelah " | " atau " // ".
  const cut = t.search(/ \| | \/\/ /);
  if (cut >= 0) t = t.slice(0, cut);

  // 3. Bersihkan nama channel (artis). Catat dulu apakah channel Topic/VEVO.
  const channelFlag = /(?:\s-\s*Topic|VEVO)$/i.test(a);
  a = a
    .replace(/\s-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+Official$/i, '')
    .trim();

  // 4. Browser (atau channel Topic/VEVO): "Artis - Judul" di judul dipecah.
  //    Discord hanya dipecah kalau artis dari sumbernya kosong.
  const titleOnly = isBrowserApp(app) || (isTitleOnlyApp(app) && givenArtist === '');
  if ((titleOnly || channelFlag) && DASH_SEP.test(t)) {
    const m = t.match(DASH_SEP);
    const left = t.slice(0, m.index).trim();
    const right = t.slice(m.index + m[0].length).trim();
    if (left && right) {
      a = left;
      t = right;
    }
  }

  // 5. Buang featuring dari judul.
  t = t
    .replace(/\s*[(\[]\s*(?:feat|ft)\.?\s[^)\]]*[)\]]/gi, '')
    .replace(/\s+(?:feat|ft)\.?\s.*$/i, '');

  // Rapikan spasi dan kutip pembuka/penutup.
  t = t.replace(/\s+/g, ' ').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  a = a.replace(/\s+/g, ' ').trim();

  return { title: t, artist: a };
}
