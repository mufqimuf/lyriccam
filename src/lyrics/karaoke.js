// karaoke.js — manual playback clock (play/pause/seek) + pencarian baris aktif
// Clock: performance.now()-based agar tidak drift, independent dari rAF.

export class KaraokeClock {
  constructor({ duration = 0, onTick, raf = (typeof requestAnimationFrame !== 'undefined') ? (cb) => requestAnimationFrame(cb) : (cb) => setTimeout(() => cb(performance.now()), 16),
 caf = (typeof cancelAnimationFrame !== 'undefined') ? (id) => cancelAnimationFrame(id) : clearTimeout } = {}) {
    this.duration = duration;
    this.onTick = onTick;
    this._rafFn = raf;
    this._cafFn = caf;
    this.time = 0;          // detik
    this.playing = false;
    this._raf = 0;
    this._anchorWall = 0;   // performance.now() saat anchor
    this._anchorTime = 0;
  }

  play() {
    if (this.playing) return;
    if (this.duration && this.time >= this.duration) this.time = 0; // loop
    this.playing = true;
    this._anchorWall = performance.now();
    this._anchorTime = this.time;
    const loop = () => {
      if (!this.playing) return;
      this.time = this._anchorTime + (performance.now() - this._anchorWall) / 1000;
      if (this.duration && this.time >= this.duration) {
        this.time = this.duration;
        this.pause();
        return;
      }
      if (this.onTick) this.onTick(this.time);
      this._raf = this._rafFn(loop);
    };
    this._raf = this._rafFn(loop);
  }

  pause() {
    if (!this.playing) return;
    this._cafFn(this._raf);
    this.playing = false;
  }

  seek(t) {
    const clamped = Math.max(0, Math.min(t, this.duration || t));
    this._anchorTime = clamped;
    this._anchorWall = performance.now();
    this.time = clamped;
    if (this.onTick) this.onTick(this.time);
  }

  setDuration(d) {
    this.duration = d;
    if (this.time > d) this.seek(0);
  }

  destroy() {
    this.pause();
    this.onTick = null;
  }
}

// Binary search baris aktif untuk waktu t: baris terakhir dengan time <= t.
// Return null sebelum baris pertama. lines harus terurut (dari parseLrc).
export function activeLineIndex(lines, t) {
  if (!lines || !lines.length || lines[0].time == null) return -1;
  if (t < lines[0].time) return -1;
  let lo = 0, hi = lines.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}

// Window baris yang tampil di overlay: baris aktif + N berikutnya
export function lyricWindow(lines, t, { before = 0, after = 3 } = {}) {
  const idx = activeLineIndex(lines, t);
  if (idx < 0) return { idx, lines: [] };
  const start = Math.max(0, idx - before);
  const end = Math.min(lines.length, idx + after + 1);
  return { idx, lines: lines.slice(start, end) };
}

// Timing per kata untuk baris aktif (efek kata per kata).
// Durasi baris = min(6, waktu baris berikutnya - waktu baris); baris terakhir 4 detik.
// Kata berbagi 0.85*dur, proporsional terhadap panjang kata + 1 (spasi).
// Return [{text, start, end}] dalam detik absolut; [] untuk idx < 0 atau teks kosong.
export function wordTimings(lines, idx) {
  if (!lines || idx == null || idx < 0 || idx >= lines.length) return [];
  const line = lines[idx];
  const words = String(line && line.text != null ? line.text : '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const time = Number(line.time) || 0;
  const next = idx + 1 < lines.length ? Number(lines[idx + 1].time) : NaN;
  const raw = Number.isFinite(next) ? next - time : 4;
  const dur = Math.min(6, Math.max(0, raw));
  const span = 0.85 * dur;
  const weights = words.map((w) => w.length + 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const out = [];
  let cursor = time;
  words.forEach((text, i) => {
    const len = span * (weights[i] / total);
    out.push({ text, start: cursor, end: cursor + len });
    cursor += len;
  });
  return out;
}

// Indeks kata terakhir dengan start <= t; -1 jika belum ada kata yang mulai.
export function activeWordIndex(words, t) {
  if (!words || !words.length || !(t >= words[0].start)) return -1;
  let lo = 0, hi = words.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].start <= t) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}
