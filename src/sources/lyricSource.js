// LyricCam — common audio source interface.
//
// Every source module (youtube.js, spotify.js, manual.js) exports an object
// implementing LyricSource:
//   getName()      -> string
//   getNowPlaying()-> { title, artist, durationSec, positionSec } | null
//   onPosition(cb) -> unsubscribe fn; cb({ positionSec }) called ~1s cadence
//   isReady()      -> bool
//
// Track change events are routed through sourceManager.js (currentTrackChanged),
// so sources only need to report data; the manager diffs identity.

export const TRACK_CHANGED = 'currentTrackChanged';
export const POSITION_TICK = 'positionTick';

/** Simple event emitter shared by sources & manager. */
export class Emitter {
  constructor() {
    this._handlers = new Map();
  }
  on(event, cb) {
    if (!this._handlers.has(event)) this._handlers.set(event, new Set());
    this._handlers.get(event).add(cb);
    return () => this._handlers.get(event)?.delete(cb);
  }
  emit(event, payload) {
    (this._handlers.get(event) || []).forEach((cb) => {
      try { cb(payload); } catch (e) { console.error('[LyricSource] handler error', e); }
    });
  }
}

/** Normalizes a raw now-playing snapshot to the canonical shape. */
export function normalizeTrack({ title, artist, durationSec, positionSec }) {
  if (title == null) return null;
  return {
    title: String(title),
    artist: artist == null ? '' : String(artist),
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    positionSec: Number.isFinite(positionSec) ? positionSec : 0,
  };
}

/** Stable identity used to detect track changes (manager compares this). */
export function trackKey(t) {
  return t ? `${t.artist}::${t.title}::${t.durationSec}` : null;
}
