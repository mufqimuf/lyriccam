// LyricCam — YouTube source: hidden IFrame Player API wrapper.
//
// Usage:
//   import { createYouTubeSource } from './sources/youtube.js';
//   const yt = createYouTubeSource(document.getElementById('yt-mount'));
//   await yt.load('https://www.youtube.com/watch?v=VIDEOID' | 'VIDEOID');
//   yt.getNowPlaying(); // { title, artist: '', durationSec, positionSec }
//   yt.seek(sec); yt.getCurrentTime();
//
// Title comes from player.getVideoData().title (available once playing).
// The iframe is hidden via CSS (1px, opacity 0, aria-hidden) — audio still plays.
// If the container is removed from the DOM, playback stops (browser policy);
// callers should keep it mounted and visually hidden.

let apiLoaderPromise = null;

function loadIframeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiLoaderPromise) return apiLoaderPromise;
  apiLoaderPromise = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => reject(new Error('Failed to load YouTube IFrame API script'));
    document.head.appendChild(s);
  });
  return apiLoaderPromise;
}

export function extractVideoId(input) {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const url = new URL(s);
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    // /embed/, /shorts/, /live/
    const m = url.pathname.match(/\/(embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[2];
  } catch { /* not a URL */ }
  return null;
}

export function createYouTubeSource(mountEl, { playerVars = {} } = {}) {
  const emitter = { on: null, emit: null };
  const handlers = new Map();
  emitter.on = (ev, cb) => {
    if (!handlers.has(ev)) handlers.set(ev, new Set());
    handlers.get(ev).add(cb);
    return () => handlers.get(ev)?.delete(cb);
  };
  emitter.emit = (ev, payload) =>
    (handlers.get(ev) || []).forEach((cb) => { try { cb(payload); } catch (e) { console.error(e); } });

  let player = null;
  let ready = false;
  let title = '';

  function ensureIframe(mount) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText =
      'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
    mount.appendChild(el);
    return el;
  }

  async function load(input) {
    const videoId = extractVideoId(input);
    if (!videoId) throw new Error(`Invalid YouTube URL or videoId: ${input}`);
    const YT = await loadIframeApi();
    if (!player) {
      player = new YT.Player(ensureIframe(mountEl), {
        videoId,
        playerVars: {
          autoplay: 1, playsinline: 1, controls: 0, rel: 0, ...playerVars,
        },
        events: {
          onReady: () => { ready = true; },
          onStateChange: (e) => {
            try { title = player.getVideoData().title || title; } catch { /* ignore */ }
            emitter.emit('stateChange', e.data); // -1 unstarted,0 ended,1 playing,2 paused,3 buffering,5 cued
          },
          onError: (e) => emitter.emit('error', e.data),
        },
      });
    } else if (ready) {
      player.loadVideoById(videoId);
    } else {
      // queued; onReady already wired with this videoId only — reload
      player = null;
      return load(input);
    }
    return videoId;
  }

  function getTitle() {
    try { title = player?.getVideoData()?.title || title; } catch { /* ignore */ }
    return title;
  }

  function getCurrentTime() {
    try { return player?.getCurrentTime() || 0; } catch { return 0; }
  }

  function getDuration() {
    try { return player?.getDuration() || 0; } catch { return 0; }
  }

  function seek(sec) {
    if (ready) player.seekTo(Number(sec) || 0, true);
  }

  function isPlaying() {
    try { return player?.getPlayerState?.() === 1; } catch { return false; }
  }

  // 1s position ticker so the source matches the LyricSource contract
  setInterval(() => {
    if (ready && isPlaying()) emitter.emit('positionTick', { positionSec: getCurrentTime() });
  }, 1000);

  return {
    getName: () => 'youtube',
    isReady: () => ready,
    load,
    getTitle,
    getCurrentTime,
    getDuration,
    seek,
    isPlaying,
    setVolume: (v) => { try { player?.setVolume(v); } catch { /* ignore */ } },
    pause: () => { try { player?.pauseVideo(); } catch { /* ignore */ } },
    play: () => { try { player?.playVideo(); } catch { /* ignore */ } },
    getNowPlaying() {
      if (!ready) return null;
      const d = getDuration();
      if (!d) return null;
      return { title: getTitle(), artist: '', durationSec: d, positionSec: getCurrentTime() };
    },
    onPosition(cb) {
      return emitter.on('positionTick', cb);
    },
    onStateChange(cb) {
      return emitter.on('stateChange', cb);
    },
    onError(cb) {
      return emitter.on('error', cb);
    },
  };
}
