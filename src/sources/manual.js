// LyricCam — manual source: user types title + artist + duration (mm:ss or seconds).
// No external dependency; useful as MVP baseline and as fallback when
// YouTube/Spotify detection fails.

export function parseDuration(input) {
  if (input == null || input === '') return 0;
  const s = String(input).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  // mm:ss or hh:mm:ss
  const parts = s.split(':').map((p) => p.trim());
  if (!parts.every((p) => /^\d+(\.\d+)?$/.test(p))) return NaN;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

export function createManualSource() {
  let track = null; // { title, artist, durationSec }
  let startedAt = 0; // Date.now() when playback "started"
  let paused = false;
  let pausePos = 0;
  const handlers = new Map();
  const on = (ev, cb) => {
    if (!handlers.has(ev)) handlers.set(ev, new Set());
    handlers.get(ev).add(cb);
    return () => handlers.get(ev)?.delete(cb);
  };
  const emit = (ev, p) =>
    (handlers.get(ev) || []).forEach((cb) => { try { cb(p); } catch (e) { console.error(e); } });

  const tick = setInterval(() => {
    if (paused) return;
    emit('positionTick', { positionSec: positionSec() });
  }, 1000);
  if (typeof tick.unref === 'function') tick.unref(); // don't keep Node alive in tests

  function positionSec() {
    if (!track) return 0;
    if (paused) return pausePos;
    return Math.min((Date.now() - startedAt) / 1000, track.durationSec);
  }

  return {
    getName: () => 'manual',
    isReady: () => Boolean(track),

    /** @param {{title, artist, duration}} input duration accepts "mm:ss" or seconds */
    setTrack(input) {
      const durationSec = parseDuration(input.duration);
      if (!input.title || !Number.isFinite(durationSec) || durationSec <= 0) {
        throw new Error('manual.setTrack: need title and duration (mm:ss or seconds)');
      }
      track = { title: input.title, artist: input.artist || '', durationSec };
      startedAt = Date.now();
      paused = false;
      pausePos = 0;
      emit('trackSet', track);
    },

    seek(sec) {
      if (!track) return;
      pausePos = Math.max(0, Math.min(Number(sec) || 0, track.durationSec));
      startedAt = Date.now() - pausePos * 1000;
      if (paused) emit('positionTick', { positionSec: pausePos });
    },
    pause() {
      if (!paused) { pausePos = positionSec(); paused = true; }
    },
    resume() {
      if (paused && track) { startedAt = Date.now() - pausePos * 1000; paused = false; }
    },
    clear() { track = null; paused = false; pausePos = 0; },

    getNowPlaying() {
      if (!track) return null;
      return { ...track, positionSec: positionSec() };
    },
    onPosition(cb) { return on('positionTick', cb); },
    onTrackSet(cb) { return on('trackSet', cb); },
  };
}
