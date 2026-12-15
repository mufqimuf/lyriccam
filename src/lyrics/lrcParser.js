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
      // 1 digit = tenths, 2 digit = hundredths, 3 digit = milliseconds.
      // padEnd turns "5" into 500 ms, "20" into 200 ms, "123" stays 123 ms.
      const fracStr = (m[3] || '0').padEnd(3, '0');
      const frac = parseInt(fracStr, 10);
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

// Estimasi waktu untuk lirik plain (tanpa timestamp): baris kosong dibuang, baris
// pertama di 5% durasi, baris terakhir di 90%, sisanya dibagi rata.
// duration <= 0 (tidak diketahui) -> pakai jumlah baris * 4 detik.
export function estimateTimes(lines, duration) {
  const items = (Array.isArray(lines) ? lines : [])
    .map((l) => String(l && l.text != null ? l.text : '').trim())
    .filter((text) => text.length > 0);
  const n = items.length;
  if (!n) return [];

  const total = Number(duration) > 0 ? Number(duration) : n * 4;
  const start = total * 0.05;
  if (n === 1) return [{ time: start, text: items[0] }];

  const end = total * 0.9;
  return items.map((text, i) => ({ time: start + ((end - start) * i) / (n - 1), text }));
}
