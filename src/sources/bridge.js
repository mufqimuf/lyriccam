// bridge.js - klien untuk helper lokal (bridge/lyricam-bridge.ps1) di localhost:8771.
// Poll GET /now-playing, lalu kirim event: 'status', 'idle', 'track', 'tick'.
// Tanpa dependensi. fetchImpl bisa diganti untuk tes.

import { Emitter } from './lyricSource.js';
import { cleanTrack, appLabel } from './cleanTrack.js';

const FETCH_TIMEOUT_MS = 800;
const FAILS_TO_DISCONNECT = 2;

export function createBridgeSource({
  url = 'http://localhost:8771/now-playing',
  interval = 1000,
  fetchImpl = fetch,
  discord = false,
} = {}) {
  const emitter = new Emitter();
  let session = 0;          // naik tiap start/stop; rantai poll lama berhenti kalau tidak cocok
  let running = false;
  let timer = 0;
  let inflight = null;      // AbortController fetch yang sedang jalan
  let connected = null;     // null = belum tahu, true/false = sudah ada hasil
  let failures = 0;
  let lastTrackKey = null;
  let lastIdleReason = null;
  let discordOn = Boolean(discord);
  let lastDiscordState = null;

  // Dengan Discord menyala, URL dapat ?discord=1 (menghormati query yang sudah ada).
  function requestUrl() {
    if (!discordOn) return url;
    return url + (url.includes('?') ? '&' : '?') + 'discord=1';
  }

  function handleDiscordState(data) {
    if (!discordOn) return;
    // Helper lama tidak mengirim field discord sama sekali.
    const state = typeof data.discord === 'string' ? data.discord : 'missing';
    if (state !== lastDiscordState) {
      lastDiscordState = state;
      emitter.emit('discord', { state });
    }
  }

  function handleOk(data) {
    handleDiscordState(data);
    if (!data.ok) {
      const reason = data.reason || 'idle';
      if (reason !== lastIdleReason) {
        lastIdleReason = reason;
        emitter.emit('idle', { reason });
      }
      return;
    }
    lastIdleReason = null; // lagu terdeteksi lagi: idle berikutnya boleh di-emit ulang
    const rawTitle = String(data.title || '');
    const rawArtist = String(data.artist || '');
    const app = String(data.app || '');
    const key = `${rawTitle}\u0000${rawArtist}\u0000${app}`;
    if (key !== lastTrackKey) {
      lastTrackKey = key;
      const cleaned = cleanTrack({ title: rawTitle, artist: rawArtist, app });
      emitter.emit('track', {
        title: cleaned.title,
        artist: cleaned.artist,
        rawTitle,
        rawArtist,
        app,
        appLabel: appLabel(app),
        durationSec: Number(data.durationSec) || 0,
      });
    }
    let positionSec = Number(data.positionSec) || 0;
    // Spotify hanya melaporkan detik utuh; posisi sebenarnya ada di [p, p+1).
    if (appLabel(app) === 'Spotify' && Number.isInteger(positionSec)) positionSec += 0.5;
    emitter.emit('tick', {
      positionSec,
      playing: Boolean(data.playing),
      durationSec: Number(data.durationSec) || 0,
      at: data.at || Date.now(),
    });
  }

  async function poll(my) {
    const ctrl = new AbortController();
    inflight = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    let data = null;
    let failReason = null;
    try {
      const res = await fetchImpl(requestUrl(), { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) {
        failReason = `http-${res.status}`;
      } else {
        try {
          data = await res.json();
          if (!data || typeof data !== 'object') failReason = 'bad-json';
        } catch {
          failReason = 'bad-json';
        }
      }
    } catch {
      failReason = 'unreachable';
    } finally {
      clearTimeout(timeout);
      if (inflight === ctrl) inflight = null;
    }
    if (my !== session) return; // stop() atau start() baru terjadi selama fetch

    if (failReason) {
      failures += 1;
      if (failures >= FAILS_TO_DISCONNECT && connected !== false) {
        connected = false;
        emitter.emit('status', { connected: false, reason: failReason });
      }
    } else {
      failures = 0;
      if (connected !== true) {
        connected = true;
        emitter.emit('status', { connected: true });
      }
      handleOk(data);
    }

    timer = setTimeout(() => poll(my), interval);
  }

  function start() {
    if (running) return;
    running = true;
    session += 1;
    connected = null;
    failures = 0;
    lastTrackKey = null;
    lastIdleReason = null;
    poll(session);
  }

  function stop() {
    running = false;
    session += 1;
    clearTimeout(timer);
    timer = 0;
    if (inflight) inflight.abort();
    inflight = null;
  }

  // Nyalakan/matikan pembacaan Discord. Mengulang memori state supaya event baru terkirim.
  function setDiscord(on) {
    discordOn = Boolean(on);
    lastDiscordState = null;
  }

  return {
    start,
    stop,
    setDiscord,
    on: (evt, cb) => emitter.on(evt, cb),
    get connected() {
      return connected === true;
    },
  };
}
