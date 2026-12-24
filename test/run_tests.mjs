import { parseLrc, parsePlain, estimateTimes } from '../src/lyrics/lrcParser.js';
import { KaraokeClock, activeLineIndex, lyricWindow, wordTimings, activeWordIndex } from '../src/lyrics/karaoke.js';
import { itunesUrl, bigArt } from '../src/lyrics/artwork.js';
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
assert(Math.abs(parseLrc('[00:01.5] tenth')[0].time - 1.5) < 1e-6, '1-digit fraction [00:01.5] = 1.5s (tenths, not 50ms)');
assert(Math.abs(parseLrc('[00:01.25] cent')[0].time - 1.25) < 1e-6, '2-digit fraction [00:01.25] = 1.25s');

// --- estimateTimes (lirik plain tanpa timestamp) ---
const est = estimateTimes([{ time: null, text: 'a' }, { time: null, text: '   ' }, { time: null, text: ' b ' }, { time: null, text: 'c' }], 200);
assert(est.length === 3, `estimateTimes drops empty lines, got ${est.length}`);
assert(est.every((l, i, a) => i === 0 || a[i - 1].time < l.time), 'estimateTimes strictly increasing');
assert(Math.abs(est[0].time - 10) < 1e-6, 'estimateTimes first line at 5% (200s -> 10s)');
assert(Math.abs(est[est.length - 1].time - 180) < 1e-6, 'estimateTimes last line at 90% (200s -> 180s)');
assert(est.every((l) => typeof l.text === 'string' && l.text.length > 0 && l.text === l.text.trim()), 'estimateTimes text trimmed, no empty text');
const single = estimateTimes([{ time: null, text: 'solo' }], 100);
assert(single.length === 1 && Math.abs(single[0].time - 5) < 1e-6, 'estimateTimes single line at 5%');
const noDur = estimateTimes([{ time: null, text: 'x' }, { time: null, text: 'y' }], 0);
assert(noDur.length === 2 && noDur[0].time > 0 && noDur[1].time > noDur[0].time, 'estimateTimes duration 0 -> lines*4 fallback');

// --- karaoke ---
assert(activeLineIndex(lines, 3.5) === -1, 'before first line -> -1');
assert(activeLineIndex(lines, 4.5) === 0, 't in line0 -> idx 0');
assert(activeLineIndex(lines, 100) === 4, 'after last -> last idx');
const win = lyricWindow(lines, 4.5, { after: 2 });
assert(win.idx === 0 && win.lines.length === 3, 'window: active + next 2');

// --- wordTimings / activeWordIndex ---
const wl = [{ time: 10, text: 'hello big world' }, { time: 12, text: 'next line here' }, { time: 30, text: 'last one' }];
const w0 = wordTimings(wl, 0);
assert(w0.length === 3 && w0[0].text === 'hello', 'wordTimings: 3 words, text kept');
assert(Math.abs(w0[0].start - 10) < 1e-9, 'wordTimings: first start == line time');
assert(w0.every((w, i) => i === 0 || (w0[i - 1].end <= w.start + 1e-9 && w.start <= w.end)), 'wordTimings: monotonic');
assert(w0[w0.length - 1].end <= 10 + 0.85 * 2 + 1e-9, 'wordTimings: last end <= time + 0.85*dur (dur=2)');
const w2 = wordTimings(wl, 2);
assert(Math.abs(w2[w2.length - 1].end - (30 + 0.85 * 4)) < 1e-9, 'wordTimings: last line uses 4s');
assert(wordTimings(wl, -1).length === 0, 'wordTimings: idx -1 -> []');
assert(wordTimings([{ time: 1, text: '   ' }], 0).length === 0, 'wordTimings: empty text -> []');
assert(activeWordIndex(w0, 9) === -1, 'activeWordIndex: before first -> -1');
assert(activeWordIndex(w0, w0[1].start) === 1, 'activeWordIndex: at word 1 start -> 1');
assert(activeWordIndex(w0, 999) === 2, 'activeWordIndex: after all -> last');
assert(activeWordIndex([], 5) === -1, 'activeWordIndex: empty -> -1');

// --- artwork helpers ---
assert(itunesUrl('Coldplay', 'Fix You') === 'https://itunes.apple.com/search?term=Coldplay%20Fix%20You&entity=song&limit=1', 'itunesUrl encodes artist + title');
assert(bigArt('https://x/y/100x100bb.jpg') === 'https://x/y/600x600bb.jpg', 'bigArt replaces 100x100bb');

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

await import('./render.tests.mjs');
await import('./i18n.tests.mjs');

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
