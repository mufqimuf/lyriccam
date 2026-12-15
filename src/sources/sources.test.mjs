// LyricCam — unit tests for src/sources logic (Node >= 18, ESM).
// Spotify API responses below are MOCK data (marked), following the documented
// shape of GET https://api.spotify.com/v1/me/player.
// Run: node --test src/sources/sources.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNowPlaying, fetchNowPlaying } from './spotify.js';
import { extractVideoId } from './youtube.js';
import { normalizeTrack, trackKey } from './lyricSource.js';
import { loadOffset } from './sourceManager.js';
import { createManualSource, parseDuration } from './manual.js';
import { appLabel, isBrowserApp, cleanTrack } from './cleanTrack.js';
import { createBridgeSource } from './bridge.js';
import { createRemote } from '../sync/remote.js';

// ---- MOCK (shape per Spotify Web API docs) ----
const MOCK_NOW_PLAYING = {
  device: { id: 'mock-device', is_active: true, name: 'Mock', type: 'Computer' },
  shuffle_state: false,
  repeat_state: 'off',
  is_playing: true,
  progress_ms: 81000,
  item: {
    album: { name: 'Mock Album' },
    artists: [{ name: 'Mock Artist A' }, { name: 'Mock Artist B' }],
    duration_ms: 210000,
    name: 'Mock Track Title',
    id: 'mocktrackid',
  },
};

test('parseNowPlaying parses documented /v1/me/player shape', () => {
  const t = parseNowPlaying(MOCK_NOW_PLAYING); // mock input
  assert.deepEqual(t, {
    trackName: 'Mock Track Title',
    artistName: 'Mock Artist A, Mock Artist B',
    durationMs: 210000,
    progressMs: 81000,
    isPlaying: true,
  });
});

test('parseNowPlaying returns null for empty/204-like payloads', () => {
  assert.equal(parseNowPlaying(null), null);
  assert.equal(parseNowPlaying({ is_playing: false, item: null }), null);
});

test('fetchNowPlaying handles 204 and error statuses', async () => {
  const ok204 = { status: 204, ok: true, headers: { get: () => null } };
  assert.equal(await fetchNowPlaying('tok', async () => ok204), null);
  const err401 = { status: 401, ok: false, headers: { get: () => null } };
  await assert.rejects(fetchNowPlaying('tok', async () => err401), /401/);
});

test('fetchNowPlaying parses mocked fetch response', async () => {
  const mockFetch = async () => ({
    status: 200,
    ok: true,
    headers: { get: () => null },
    json: async () => MOCK_NOW_PLAYING, // mock
  });
  const t = await fetchNowPlaying('fake-token', mockFetch);
  assert.equal(t.trackName, 'Mock Track Title');
  assert.equal(t.progressMs, 81000);
});

// ---- youtube ----
test('extractVideoId handles URLs and bare IDs', () => {
  assert.equal(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoId('not-a-url'), null);
});

// ---- lyricSource ----
test('normalizeTrack and trackKey', () => {
  const t = normalizeTrack({ title: 'A', artist: 'B', durationSec: 100, positionSec: 5 });
  assert.equal(t.title, 'A');
  assert.equal(trackKey(t), 'B::A::100');
  assert.equal(trackKey(null), null);
});

// ---- manual ----
test('parseDuration accepts seconds and mm:ss', () => {
  assert.equal(parseDuration('90'), 90);
  assert.equal(parseDuration('3:21'), 201);
  assert.equal(parseDuration('1:02:03'), 3723);
  assert.ok(Number.isNaN(parseDuration('abc')));
});

test('manual source getNowPlaying + seek', () => {
  const src = createManualSource();
  assert.equal(src.getNowPlaying(), null);
  src.setTrack({ title: 'Song X', artist: 'Y', duration: '3:30' });
  const np = src.getNowPlaying();
  assert.equal(np.title, 'Song X');
  assert.equal(np.durationSec, 210);
  assert.ok(np.positionSec < 2);
  src.seek(120);
  assert.ok(Math.abs(src.getNowPlaying().positionSec - 120) < 2);
  assert.throws(() => src.setTrack({ title: 'no duration', duration: 'xx' }));
});

// ---- sourceManager offset (pure part) ----
class MockStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.get(k) ?? null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}
test('loadOffset defaults to 0 and reads persisted values', () => {
  const s = new MockStorage();
  assert.equal(loadOffset(s), 0);
  s.setItem('lyriccam_source_offset_sec', '1.5');
  assert.equal(loadOffset(s), 1.5);
});

// ---- cleanTrack (UNIT-001) ----
test('appLabel maps known apps and falls back', () => {
  assert.equal(appLabel('Spotify.exe'), 'Spotify');
  assert.equal(appLabel('MSEdge'), 'Edge');
  assert.equal(appLabel('chrome.exe'), 'Chrome');
  assert.equal(appLabel('firefox'), 'Firefox');
  assert.equal(appLabel('brave'), 'Brave');
  assert.equal(appLabel('opera'), 'Opera');
  assert.equal(appLabel('vlc.exe'), 'vlc.exe');
  assert.equal(appLabel(''), 'pemutar');
  assert.equal(isBrowserApp('Chrome'), true);
  assert.equal(isBrowserApp('Spotify.exe'), false);
});

test('cleanTrack leaves Spotify input untouched', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Mr. Loverman', artist: 'Ricky Montgomery', app: 'Spotify.exe' }),
    { title: 'Mr. Loverman', artist: 'Ricky Montgomery' },
  );
});

test('cleanTrack handles YouTube channel and video title', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Coldplay - Yellow (Official Video)', artist: 'ColdplayVEVO', app: 'Chrome' }),
    { title: 'Yellow', artist: 'Coldplay' },
  );
});

test('cleanTrack removes bracket noise and Topic suffix', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Iris [Official Music Video]', artist: 'Goo Goo Dolls - Topic', app: 'MSEdge' }),
    { title: 'Iris', artist: 'Goo Goo Dolls' },
  );
});

test('cleanTrack cuts after pipe and // separators', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Song Name | Live at X', artist: 'Band', app: 'Chrome' }),
    { title: 'Song Name', artist: 'Band' },
  );
  assert.equal(cleanTrack({ title: 'Song // Live', artist: 'B', app: 'Spotify' }).title, 'Song');
});

test('cleanTrack removes featuring credits', () => {
  assert.equal(cleanTrack({ title: 'A (feat. B)', artist: 'X', app: 'Spotify' }).title, 'A');
  assert.equal(cleanTrack({ title: 'A ft. B', artist: 'X', app: 'Spotify' }).title, 'A');
});

test('cleanTrack splits en dash and em dash in browser titles', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Band – Song', artist: 'Some Channel', app: 'Chrome' }),
    { title: 'Song', artist: 'Band' },
  );
  assert.deepEqual(
    cleanTrack({ title: 'Band — Song', artist: 'Some Channel', app: 'Chrome' }),
    { title: 'Song', artist: 'Band' },
  );
});

test('cleanTrack keeps Spotify dash titles intact', () => {
  assert.equal(
    cleanTrack({ title: 'Part - One', artist: 'Band', app: 'Spotify.exe' }).title,
    'Part - One',
  );
});

// ---- bridge (UNIT-002) ----
function fakeFetch(responses) {
  let i = 0;
  return async () => {
    const r = responses[Math.min(i, responses.length - 1)];
    i += 1;
    if (r instanceof Error) throw r;
    return { ok: true, status: 200, json: async () => r };
  };
}

test('bridge emits one track and a tick per poll', async () => {
  const payload = {
    ok: true, app: 'Spotify.exe', title: 'Mr. Loverman', artist: 'Ricky Montgomery',
    album: 'x', durationSec: 217, positionSec: 160, playing: true, at: 1,
  };
  const src = createBridgeSource({ interval: 5, fetchImpl: fakeFetch([payload, payload]) });
  const tracks = [];
  const ticks = [];
  src.on('track', (t) => tracks.push(t));
  src.on('tick', (t) => ticks.push(t));
  const done = new Promise((resolve) => src.on('tick', () => { if (ticks.length >= 2) resolve(); }));
  src.start();
  await done;
  src.stop();
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].title, 'Mr. Loverman');
  assert.equal(tracks[0].artist, 'Ricky Montgomery');
  assert.equal(tracks[0].appLabel, 'Spotify');
  assert.equal(ticks[0].positionSec, 160.5);
  assert.equal(ticks[0].playing, true);
});

test('bridge reports disconnected after two failed fetches', async () => {
  const src = createBridgeSource({ interval: 5, fetchImpl: fakeFetch([new Error('down')]) });
  const statuses = [];
  const got = new Promise((resolve) => src.on('status', (s) => { statuses.push(s); resolve(); }));
  src.start();
  await got;
  src.stop();
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].connected, false);
  assert.equal(src.connected, false);
});

// ---- remote sync (UNIT-003) ----
// Fake fetch: mencatat panggilan, lalu mengembalikan respons yang sudah ditentukan.
function recordingFetch(respond) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  return { fn, calls };
}

test('remote pushSettings sends POST text/plain JSON and returns true on 204', async () => {
  const settings = { theme: 'neon', format: '16:9', depth: 0, offset: 0.5, autoDetect: true, v: 1 };
  const rec = recordingFetch(() => ({ ok: true, status: 204, json: async () => null }));
  const remote = createRemote({ fetchImpl: rec.fn });
  assert.equal(await remote.pushSettings(settings), true);
  assert.equal(rec.calls.length, 1);
  assert.equal(rec.calls[0].url, 'http://localhost:8771/settings');
  assert.equal(rec.calls[0].init.method, 'POST');
  assert.equal(rec.calls[0].init.headers['Content-Type'], 'text/plain');
  assert.deepEqual(JSON.parse(rec.calls[0].init.body), settings);
});

test('remote pullSettings returns data from the helper envelope', async () => {
  const data = { theme: 'subtitle', format: '4:3', depth: 1, offset: -1, autoDetect: false, v: 1 };
  const rec = recordingFetch(() => ({ ok: true, status: 200, json: async () => ({ ok: true, at: 5, data }) }));
  const remote = createRemote({ fetchImpl: rec.fn });
  assert.deepEqual(await remote.pullSettings(), data);
  assert.equal(rec.calls[0].url, 'http://localhost:8771/settings');
});

test('remote pull returns null for ok:false, HTTP errors and throws', async () => {
  const empty = createRemote({ fetchImpl: recordingFetch(() => ({ ok: true, status: 200, json: async () => ({ ok: false, reason: 'empty' }) })).fn });
  assert.equal(await empty.pullSettings(), null);
  assert.equal(await empty.pullStatus(), null);
  const http500 = createRemote({ fetchImpl: recordingFetch(() => ({ ok: false, status: 500, json: async () => ({}) })).fn });
  assert.equal(await http500.pullStatus(), null);
  const down = createRemote({ fetchImpl: async () => { throw new Error('down'); } });
  assert.equal(await down.pullSettings(), null);
});

test('remote push returns false on 403, HTTP errors and throws', async () => {
  const forbidden = createRemote({ fetchImpl: recordingFetch(() => ({ ok: false, status: 403 })).fn });
  assert.equal(await forbidden.pushStatus({ camera: 'ok' }), false);
  const down = createRemote({ fetchImpl: async () => { throw new Error('down'); } });
  assert.equal(await down.pushSettings({ theme: 'x' }), false);
  assert.equal(await down.pushStatus({ camera: 'off' }), false);
});

test('remote status round-trip shape', async () => {
  const status = { camera: 'ok', cameraLabel: 'Test Cam', theme: 'neon', format: '16:9', segmenter: 'off', track: 'A - B' };
  const rec = recordingFetch((url, init) => {
    if (init.method === 'POST') return { ok: true, status: 204, json: async () => null };
    return { ok: true, status: 200, json: async () => ({ ok: true, at: 1234, data: status }) };
  });
  const remote = createRemote({ fetchImpl: rec.fn });
  assert.equal(await remote.pushStatus(status), true);
  assert.equal(rec.calls[0].url, 'http://localhost:8771/output-status');
  assert.deepEqual(await remote.pullStatus(), { at: 1234, data: status });
});

test('remote aborts a hanging fetch after the timeout and returns null', async () => {
  const hanging = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const remote = createRemote({ fetchImpl: hanging });
  const started = Date.now();
  assert.equal(await remote.pullSettings(), null);
  assert.equal(await remote.pushSettings({ theme: 'x' }), false);
  assert.ok(Date.now() - started < 3000);
});
