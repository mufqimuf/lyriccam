// LyricCam — source manager: unified LyricSource interface + track-change events
// + global offset calibration (persisted in localStorage).
//
// Usage:
//   import { createSourceManager } from './sources/sourceManager.js';
//   const mgr = createSourceManager();
//   mgr.registerSource(ytSource); mgr.registerSource(spotifySource); ...
//   mgr.setActive('youtube');
//   mgr.getNowPlaying();                 // { title, artist, durationSec, positionSec }
//   mgr.on('currentTrackChanged', cb);   // cb({previous, current})
//   mgr.on('positionTick', cb);          // cb({ positionSec }) — offset applied
//   mgr.offset.nudge(0.5); mgr.offset.get(); // ±0.5s calibration, persisted

import { trackKey } from './lyricSource.js';

const OFFSET_KEY = 'lyriccam_source_offset_sec';
const ACTIVE_KEY = 'lyriccam_active_source';

export function loadOffset(storage = localStorage) {
  const v = Number(storage.getItem(OFFSET_KEY));
  return Number.isFinite(v) ? v : 0;
}

export function createSourceManager({ storage = localStorage } = {}) {
  const sources = new Map(); // name -> source
  let activeName = storage.getItem(ACTIVE_KEY) || null;
  let lastKey = null;
  let lastPos = 0;
  const handlers = new Map();
  const on = (ev, cb) => {
    if (!handlers.has(ev)) handlers.set(ev, new Set());
    handlers.get(ev).add(cb);
    return () => handlers.get(ev)?.delete(cb);
  };
  const emit = (ev, p) =>
    (handlers.get(ev) || []).forEach((cb) => { try { cb(p); } catch (e) { console.error(e); } });

  // --- offset calibration (global, applies to every source's position) ---
  const offset = {
    get: () => loadOffset(storage),
    set(sec) {
      const v = Number(sec);
      if (!Number.isFinite(v)) throw new Error('offset must be a number');
      storage.setItem(OFFSET_KEY, String(v));
      emit('offsetChanged', v);
    },
    /** nudge(+0.5) shifts lyrics later by half a second; nudge(-0.5) earlier */
    nudge(delta) { this.set(this.get() + delta); },
    reset() { this.set(0); },
  };

  function checkTrackChanged(np) {
    const key = trackKey(np);
    if (key !== lastKey) {
      const previous = lastKey;
      lastKey = key;
      emit('currentTrackChanged', { previous, current: np });
    }
  }

  // Forward position ticks from the active source; detect track changes.
  let unsubPosition = null;
  function wireSource(src) {
    if (unsubPosition) unsubPosition();
    unsubPosition = src.onPosition(({ positionSec }) => {
      lastPos = positionSec;
      emit('positionTick', { positionSec: positionSec + offset.get() });
    });
    if (typeof src.onTrackSet === 'function') {
      src.onTrackSet(() => checkTrackChanged(src.getNowPlaying()));
    }
    lastKey = null; // force re-diff on the new source
    const np = src.getNowPlaying();
    if (np) checkTrackChanged(np);
  }

  return {
    registerSource(src) {
      const name = src.getName();
      sources.set(name, src);
      // wire now, but only the diff-checker (position wiring happens on setActive)
      if (name === activeName) wireSource(src);
      return name;
    },
    unregisterSource(name) {
      sources.delete(name);
      if (activeName === name) { activeName = null; storage.removeItem(ACTIVE_KEY); }
    },
    getActive() { return activeName; },
    setActive(name) {
      const src = sources.get(name);
      if (!src) throw new Error(`Unknown source: ${name}`);
      activeName = name;
      storage.setItem(ACTIVE_KEY, name);
      wireSource(src);
      emit('activeChanged', name);
    },
    /** Canonical interface: { title, artist, durationSec, positionSec } | null
     *  positionSec is offset-calibrated. */
    getNowPlaying() {
      const src = activeName && sources.get(activeName);
      if (!src) return null;
      const np = src.getNowPlaying();
      if (!np) return null;
      checkTrackChanged(np);
      lastPos = np.positionSec;
      return { ...np, positionSec: np.positionSec + offset.get() };
    },
    getRawPosition() { return lastPos; },
    getOffset() { return offset; },
    /** Adapter for any source exposing seek(sec) (youtube, manual). */
    seek(sec) { sources.get(activeName)?.seek?.(sec); },
    on,
    listSources: () => [...sources.keys()],
  };
}
