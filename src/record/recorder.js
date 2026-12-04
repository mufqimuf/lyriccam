/**
 * recorder.js — LyricCam canvas recorder.
 *
 * canvas.captureStream(30) + optional audio track merge -> MediaRecorder -> WebM Blob.
 * Codec preference (verified against MediaRecorder.isTypeSupported at runtime):
 *   'video/webm;codecs=vp9,opus' -> 'video/webm;codecs=vp8,opus' -> 'video/webm' -> 'video/mp4' (Safari fallback).
 *
 * API:
 *   import { Recorder } from './recorder.js';
 *   await Recorder.start(canvas, { audioStream?: MediaStream, fps?: 30, videoBitsPerSecond?: 8_000_000 });
 *   const blob = await Recorder.stop();      // Promise<Blob> video/webm (or mp4 fallback)
 *   Recorder.isSupported();                  // { captureStream, mediaRecorder }
 *   Recorder.download(blob, 'clip.webm');
 *
 * Audio notes (see project plan):
 *  - Spotify audio cannot be captured directly (CORS/DRM).
 *  - YouTube embedded player: route audio via MediaElementSource -> MediaStreamDestination
 *    and pass that stream as opts.audioStream.
 *  - Alternative for any source: getDisplayMedia({ video:true, audio:true }) with
 *    "share tab audio", pass its audio track(s) as opts.audioStream.
 */

const recorder = {
  /** @type MediaRecorder|null */ _mr: null,
  /** @type MediaStream|null */ _stream: null,
  _chunks: [],
  _mimeType: '',
  _resolveStop: null,
};

const CANDIDATE_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2', // Safari-only fallback
  'video/mp4',
];

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  for (const t of CANDIDATE_TYPES) {
    try { if (MediaRecorder.isTypeSupported(t)) return t; } catch { /* ignore */ }
  }
  return '';
}

function isSupported() {
  const hasCapture = typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  const hasRecorder = typeof MediaRecorder !== 'undefined';
  return { captureStream: hasCapture, mediaRecorder: hasRecorder, supported: hasCapture && hasRecorder };
}

/**
 * Start recording a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {object} [opts]
 * @param {MediaStream} [opts.audioStream]  optional audio (mic, YouTube MediaElementSource,
 *        or getDisplayMedia tab audio). Its audio tracks are merged into the canvas stream.
 * @param {number} [opts.fps=30]
 * @param {number} [opts.videoBitsPerSecond]
 * @param {string} [opts.mimeType]  override; must pass MediaRecorder.isTypeSupported
 */
async function start(canvas, opts = {}) {
  if (recorder._mr) throw new Error('Recorder already active — call stop() first.');
  const sup = isSupported();
  if (!sup.supported) {
    throw new Error(`MediaRecorder/captureStream not supported here (captureStream=${sup.captureStream}, mediaRecorder=${sup.mediaRecorder}).`);
  }

  const stream = canvas.captureStream(opts.fps ?? 30);

  if (opts.audioStream) {
    for (const t of opts.audioStream.getAudioTracks()) stream.addTrack(t);
  }

  let mimeType = opts.mimeType || pickMimeType();
  if (mimeType && !MediaRecorder.isTypeSupported(mimeType)) mimeType = '';
  recorder._mimeType = mimeType;

  const mrOpts = { videoBitsPerSecond: opts.videoBitsPerSecond ?? 8_000_000 };
  if (mimeType) mrOpts.mimeType = mimeType;

  const mr = new MediaRecorder(stream, mrOpts);
  recorder._chunks = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) recorder._chunks.push(e.data); };

  const done = new Promise((resolve) => { recorder._resolveStop = resolve; });
  mr.onstop = () => {
    const type = recorder._mimeType || 'video/webm';
    const blob = new Blob(recorder._chunks, { type });
    recorder._mr = null;
    // Stop only tracks we created from the canvas (don't kill external audio sources)
    recorder._stream.getVideoTracks().forEach(t => t.stop());
    recorder._stream = null;
    recorder._resolveStop(blob);
  };

  mr.start(250); // gather chunks every 250ms so stop() yields a complete file quickly
  recorder._mr = mr;
  recorder._stream = stream;
  return { stream, mimeType: mimeType || 'default' };
}

/** Stop recording; resolves with the recorded Blob (WebM where supported). */
function stop() {
  return new Promise((resolve, reject) => {
    const mr = recorder._mr;
    if (!mr) return reject(new Error('Recorder not started.'));
    // resolve via onstop -> _resolveStop
    const prevResolve = recorder._resolveStop;
    recorder._resolveStop = (blob) => { prevResolve(blob); resolve(blob); };
    try { mr.stop(); } catch (err) { reject(err); }
  });
}

/** Trigger a browser download of a Blob. */
function download(blob, filename = 'lyriccam.webm') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const Recorder = { start, stop, download, isSupported, pickMimeType };
export default Recorder;
