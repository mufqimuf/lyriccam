/**
 * share.js — LyricCam share helpers.
 *
 * Primary: navigator.share({ files: [File] }) — works on iOS Safari 15+ / Android Chrome
 * over HTTPS. Fallback: anchor-download via Recorder.download.
 *
 * API:
 *   import { shareVideo } from './share.js';
 *   const result = await shareVideo(blob, 'clip.webm');  // { method: 'share'|'download', ... }
 *   shareVideo.isSupported();                             // { webShare, webShareFiles, httpsOnly }
 */

/** Feature-detect Web Share API incl. file sharing. */
function isSupported() {
  const webShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  let webShareFiles = false;
  if (webShare) {
    try {
      // navigator.canShare({files}) is the accurate check (Safari 15+/Chrome 93+)
      const testFile = new File([new Blob(['t'])], 'probe.webm', { type: 'video/webm' });
      webShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [testFile] });
    } catch { webShareFiles = false; }
  }
  const httpsOnly = typeof window !== 'undefined'
    && (window.isSecureContext || location.protocol === 'https:' || location.hostname === 'localhost');
  return { webShare, webShareFiles, httpsOnly };
}

/**
 * Share (or download) a recorded video blob.
 * @param {Blob} blob
 * @param {string} filename
 * @param {object} [opts] { title, text } passed to navigator.share
 * @returns {Promise<{method:'share'|'download', aborted?:boolean, error?:string}>}
 */
async function shareVideo(blob, filename = 'lyriccam.webm', opts = {}) {
  const sup = isSupported();
  if (sup.webShareFiles && sup.httpsOnly) {
    try {
      const file = new File([blob], filename, { type: blob.type || 'video/webm' });
      await navigator.share({
        files: [file],
        title: opts.title || 'LyricCam',
        text: opts.text || '',
      });
      return { method: 'share' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { method: 'share', aborted: true };
      // fall through to download
      return { method: 'download', error: String(err && err.message || err) };
    }
  }
  // Fallback: download
  const { default: Recorder } = await import('./recorder.js');
  Recorder.download(blob, filename);
  return { method: 'download', error: sup.webShareFiles ? undefined : 'Web Share API with files unavailable' };
}

export const Share = { shareVideo, isSupported };
export default Share;
