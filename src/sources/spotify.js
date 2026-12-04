// LyricCam — Spotify source: Web API now-playing poller.
//
// Verified response shape (Spotify Web API, GET /v1/me/player,
// scope: user-read-playback-state):
//   {
//     is_playing: boolean,
//     progress_ms: number|null,
//     item: {
//       name: string,
//       artists: [{ name: string }, ...],
//       duration_ms: number,
//       ...album, id, uri, ...
//     } | null        // null between tracks / for some episodes
//   }
// 204 No Content when nothing is playing / no active device.
//
// Usage:
//   import { createSpotifySource } from './sources/spotify.js';
//   const src = createSpotifySource();
//   await src.setToken(token);      // token provided from outside; see startImplicitOAuth
//   src.startPolling(2000);
//   src.getNowPlaying();            // { title, artist, durationSec, positionSec }
//
// OAuth: this module NEVER hardcodes credentials. The user supplies their own
// Client ID (Spotify Developer Dashboard → app → Client ID; add your
// redirect URI in the app settings, scopes: user-read-playback-state).
// startImplicitOAuth() runs the Authorization Code flow with PKCE
// (implicit flow is deprecated by Spotify for new apps as of Nov 2025).

export const SPOTIFY_NOW_PLAYING_URL = 'https://api.spotify.com/v1/me/player';
export const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
export const SPOTIFY_SCOPES = ['user-read-playback-state'];

/** Pure parser — exported for unit tests. */
export function parseNowPlaying(data) {
  if (!data || !data.item || !data.item.name) return null;
  return {
    trackName: data.item.name,
    artistName: (data.item.artists || []).map((a) => a.name).filter(Boolean).join(', '),
    durationMs: data.item.duration_ms ?? 0,
    progressMs: data.progress_ms ?? 0,
    isPlaying: Boolean(data.is_playing),
  };
}

/** Pure fetch+parse — token passed in by caller. */
export async function fetchNowPlaying(token, fetchImpl = fetch) {
  const res = await fetchImpl(SPOTIFY_NOW_PLAYING_URL, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 204) return null;
  if (res.status === 401) throw new Error('Spotify token expired or invalid (401)');
  if (res.status === 429) {
    const retry = Number(res.headers.get('Retry-After')) || 5;
    throw new Error(`Spotify rate limited (429), retry after ${retry}s`);
  }
  if (!res.ok) throw new Error(`Spotify /me/player failed: HTTP ${res.status}`);
  return parseNowPlaying(await res.json());
}

// ---------------------------------------------------------------------------
// OAuth: Authorization Code with PKCE (recommended by Spotify for browser apps).
// Redirect URI must be registered in the Spotify Developer Dashboard.
// The access token + expiry are persisted in localStorage under `lyriccam_sp_token`.
// ---------------------------------------------------------------------------

export function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function pkcePair() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

/**
 * Redirects the browser to Spotify's authorize page. Call from a click handler.
 * @param {string} clientId  user-supplied Client ID
 * @param {string} redirectUri exact redirect URI registered in the dashboard
 */
export async function startOAuth(clientId, redirectUri) {
  const { verifier, challenge } = await pkcePair();
  sessionStorage.setItem('lyriccam_pkce_verifier', verifier);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SPOTIFY_SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  location.assign(`${SPOTIFY_AUTH_URL}?${params}`);
}

/** Call once on app load: if ?code= is present, exchanges it for a token. Returns token or null. */
export async function completeOAuth(clientId, redirectUri) {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  if (!code) return null;
  const verifier = sessionStorage.getItem('lyriccam_pkce_verifier');
  if (!verifier) return null;
  const res = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error(`Token exchange failed: HTTP ${res.status}`);
  const tok = await res.json();
  localStorage.setItem('lyriccam_sp_token', tok.access_token);
  if (tok.refresh_token) localStorage.setItem('lyriccam_sp_refresh', tok.refresh_token);
  history.replaceState(null, '', location.pathname); // clean ?code=
  return tok.access_token;
}

export function getStoredToken() {
  return localStorage.getItem('lyriccam_sp_token');
}

// ---------------------------------------------------------------------------
// Polling source factory
// ---------------------------------------------------------------------------

export function createSpotifySource({ pollIntervalMs = 2000, fetchImpl = fetch } = {}) {
  let token = getStoredToken();
  let timer = null;
  let last = null;
  const handlers = new Map();
  const on = (ev, cb) => {
    if (!handlers.has(ev)) handlers.set(ev, new Set());
    handlers.get(ev).add(cb);
    return () => handlers.get(ev)?.delete(cb);
  };
  const emit = (ev, p) =>
    (handlers.get(ev) || []).forEach((cb) => { try { cb(p); } catch (e) { console.error(e); } });

  async function poll() {
    if (!token) return;
    try {
      last = await fetchNowPlaying(token, fetchImpl);
      emit('nowPlaying', last);
    } catch (e) {
      emit('error', e);
    }
  }

  const source = {
    getName: () => 'spotify',
    isReady: () => Boolean(token),
    _lastAt: 0,
    setToken(t) { token = t; localStorage.setItem('lyriccam_sp_token', t); },
    startPolling() {
      this.stopPolling();
      poll();
      timer = setInterval(poll, pollIntervalMs);
    },
    stopPolling() { if (timer) { clearInterval(timer); timer = null; } },
    /** Latest snapshot {trackName, artistName, durationMs, progressMs, isPlaying} | null */
    getLastPoll() { return last; },
    getNowPlaying() {
      if (!last) return null;
      // interpolate progress between polls for smoother sync
      const ageSec = Math.max(0, (Date.now() - source._lastAt) / 1000);
      const pos = last.progressMs / 1000 + (last.isPlaying ? ageSec : 0);
      return {
        title: last.trackName,
        artist: last.artistName,
        durationSec: last.durationMs / 1000,
        positionSec: Math.min(pos, last.durationMs / 1000),
      };
    },
    onPosition(cb) {
      return on('nowPlaying', () => cb({ positionSec: this.getNowPlaying()?.positionSec ?? 0 }));
    },
    onNowPlaying(cb) { return on('nowPlaying', cb); },
    onError(cb) { return on('error', cb); },
  };

  const _poll = poll;
  poll = async () => { source._lastAt = Date.now(); return _poll(); };

  return source;
}
