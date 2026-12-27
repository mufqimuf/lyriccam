// LyricCam — event emitter used by the song source (bridge.js).

/** Simple event emitter. */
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
