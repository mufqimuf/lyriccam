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
