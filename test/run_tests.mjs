import { parseLrc, parsePlain } from '../src/lyrics/lrcParser.js';
import { KaraokeClock, activeLineIndex, lyricWindow } from '../src/lyrics/karaoke.js';
import { fetchLyrics } from '../src/lyrics/lrclib.js';

const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

// --- parser ---
const lrc = `[ti:Test]\n[offset:+1000]\n[00:05.20] first\n[00:10.5] second\n[00:03.00][00:07.00] dup\nbad line\n[01:02.123] three`;
const lines = parseLrc(lrc);
assert(lines.length === 5, `parse: 5 lines (multi-stamp expand), got ${lines.length}`);
assert(Math.abs(lines[0].time - 4.0) < 1e-6, 'offset +1000ms applied (3.00 -> 4.00)');
assert(lines.map(l => l.time).every((t, i, a) => i === 0 || a[i-1] <= t), 'sorted');
assert(lines[0].text === 'dup', 'multi-stamp line text kept');
assert(Math.abs(lines[4].time - 63.123) < 1e-6, 'ms fraction 3-digit parsed (62.123 + 1 = 63.123)');
assert(parseLrc('') === '' || parseLrc('').length === 0, 'empty input -> []');

// --- karaoke ---
assert(activeLineIndex(lines, 3.5) === -1, 'before first line -> -1');
assert(activeLineIndex(lines, 4.5) === 0, 't in line0 -> idx 0');
assert(activeLineIndex(lines, 100) === 4, 'after last -> last idx');
const win = lyricWindow(lines, 4.5, { after: 2 });
assert(win.idx === 0 && win.lines.length === 3, 'window: active + next 2');

// --- clock (async) ---
await new Promise((done) => {
  const c = new KaraokeClock({ duration: 0.3, onTick: null });
  c.play();
  setTimeout(() => c.pause(), 100);
  setTimeout(() => {
    const t1 = c.time;
    assert(t1 >= 0.08 && t1 < 0.3, `clock advances (~0.1s), got ${t1.toFixed(3)}`);
    c.play(); // resume from paused position
    setTimeout(() => {
      assert(c.time > t1 + 0.05, 'clock resumes correctly');
      c.seek(0.0);
      assert(Math.abs(c.time) < 0.05, 'seek(0) works');
      c.pause();
      done();
    }, 120);
  }, 150);
});

// --- live LRCLIB chain (server context, real network) ---
const res = await fetchLyrics({ artist: 'Coldplay', title: 'Fix You', duration: 295 });
console.log('live fetch source:', res.source, '| synced:', res.synced, '| instrumental:', res.instrumental);
assert(res.synced, 'live LRCLIB /api/get returned synced lyrics');
const parsed = parseLrc(res.rawLrc);
assert(parsed.length > 20, `live LRC parsed to ${parsed.length} lines`);
console.log('first 3 lines:', parsed.slice(0, 3).map(l => `${l.time.toFixed(1)} ${l.text}`));

// plain fallback path (fake artist won't match; lyrics.ovh too -> expect throw)
try {
  await fetchLyrics({ artist: 'Zzqx NoArtist', title: 'NoTrack99' });
  console.log('unexpected success');
} catch (e) {
  assert(true, 'no-results throws cleanly: ' + e.message);
}
console.log('ALL DONE');
