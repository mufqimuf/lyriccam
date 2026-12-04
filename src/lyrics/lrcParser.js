// lrcParser.js — parse LRC text jadi [{time, text}] terurut, support offset tag
// Format baris: [mm:ss.xx] text  (bisa multi timestamp per baris: [00:01.2][00:05.0] text)
// Global offset: [offset:+500] / [offset:-200] milidetik (positif = lirik maju/lebih cepat tampil,
// sesuai konvensi umum: waktu efektif = tagTime + offset).

const TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_RE = /\[offset:\s*([+-]?\d+)\s*\]/i;

export function parseLrc(lrcText) {
  if (typeof lrcText !== 'string' || !lrcText.trim()) return [];

  let offsetMs = 0;
  const om = lrcText.match(OFFSET_RE);
  if (om) offsetMs = parseInt(om[1], 10) || 0;

  const lines = [];
  for (const raw of lrcText.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (!line || line[0] !== '[') continue;
    if (OFFSET_RE.test(line) && !TIME_RE.test(line)) continue; // baris tag metadata
    TIME_RE.lastIndex = 0;

    const stamps = [];
    let m;
    while ((m = TIME_RE.exec(line)) !== null) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const fracStr = m[3] || '0';
      // 2 digit = centisecond, 3 digit = millisecond
      const frac = fracStr.length === 3 ? parseInt(fracStr, 10) : parseInt(fracStr, 10) * 10;
      stamps.push(min * 60 + sec + frac / 1000);
    }
    if (!stamps.length) continue;

    const text = line.replace(TIME_RE, '').trim();
    for (const t of stamps) {
      lines.push({ time: Math.max(0, t + offsetMs / 1000), text });
    }
  }

  lines.sort((a, b) => a.time - b.time);
  return lines;
}

// Null-safe: plain lyrics (lyrics.ovh / plainLyrics) → pseudo-lines tanpa waktu
export function parsePlain(plainText) {
  if (!plainText) return [];
  return plainText
    .split(/\r\n|\r|\n/)
    .map((t) => ({ time: null, text: t }));
}
