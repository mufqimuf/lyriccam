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
import { appLabel, isBrowserApp, isTitleOnlyApp, cleanTrack } from './cleanTrack.js';
import { createBridgeSource } from './bridge.js';
import { fetchLyrics } from '../lyrics/lrclib.js';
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

// ---- Discord (UNIT-003) ----
// Data uji dibuat-buatan. Tidak ada teks pesan Discord nyata di sini.

test('appLabel maps Discord and isTitleOnlyApp covers browsers and Discord', () => {
  assert.equal(appLabel('Discord'), 'Discord');
  assert.equal(isBrowserApp('Discord'), false);
  assert.equal(isTitleOnlyApp('Discord'), true);
  assert.equal(isTitleOnlyApp('Chrome'), true);
  assert.equal(isTitleOnlyApp('Spotify.exe'), false);
});

test('cleanTrack splits Artist - Title for Discord only when artist is empty', () => {
  assert.deepEqual(
    cleanTrack({ title: 'Mock Artist - Mock Title', artist: '', app: 'Discord' }),
    { title: 'Mock Title', artist: 'Mock Artist' },
  );
  assert.deepEqual(
    cleanTrack({ title: 'Mock Artist - Mock Title', artist: 'Given Artist', app: 'Discord' }),
    { title: 'Mock Artist - Mock Title', artist: 'Given Artist' },
  );
  assert.deepEqual(
    cleanTrack({ title: 'Plain Title', artist: '', app: 'Discord' }),
    { title: 'Plain Title', artist: '' },
  );
});

test('cleanTrack keeps Spotify and Discord-with-artist behaviour unchanged for dash titles', () => {
  assert.equal(cleanTrack({ title: 'A - B', artist: '', app: 'Spotify.exe' }).title, 'A - B');
  assert.equal(cleanTrack({ title: 'A - B', artist: 'X', app: 'Chrome' }).title, 'B');
});

// Bridge: fetch palsu yang mencatat URL dan mengembalikan payload berurutan (yang terakhir diulang).
function urlRecorder(payloads) {
  const calls = [];
  let i = 0;
  const fn = async (url) => {
    calls.push(String(url));
    const p = payloads[Math.min(i, payloads.length - 1)];
    i += 1;
    return { ok: true, status: 200, json: async () => p };
  };
  return { fn, calls };
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test('bridge URL unchanged when Discord is off; adds discord=1 when on and respects query', async () => {
  const off = urlRecorder([{ ok: false, reason: 'no-session', at: 1 }]);
  const srcOff = createBridgeSource({ interval: 5, fetchImpl: off.fn });
  srcOff.start();
  await pause(25);
  srcOff.stop();
  assert.equal(off.calls[0], 'http://localhost:8771/now-playing');

  const on = urlRecorder([{ ok: false, reason: 'no-session', discord: 'no-app', at: 1 }]);
  const srcOn = createBridgeSource({ interval: 5, fetchImpl: on.fn, discord: true });
  srcOn.start();
  await pause(25);
  srcOn.stop();
  assert.equal(on.calls[0], 'http://localhost:8771/now-playing?discord=1');

  const withQuery = urlRecorder([{ ok: false, reason: 'x', discord: 'no-app', at: 1 }]);
  const srcQ = createBridgeSource({ url: 'http://h/now-playing?a=1', interval: 5, fetchImpl: withQuery.fn });
  srcQ.setDiscord(true);
  srcQ.start();
  await pause(25);
  srcQ.stop();
  assert.equal(withQuery.calls[0], 'http://h/now-playing?a=1&discord=1');
});

test('bridge setDiscord toggles URL and emits discord state on change only', async () => {
  const rec = urlRecorder([
    { ok: false, reason: 'idle', discord: 'no-app', at: 1 },
    { ok: false, reason: 'idle', discord: 'no-app', at: 2 },
    { ok: true, app: 'Discord', title: 'T', artist: '', durationSec: 0, positionSec: 0, playing: true, discord: 'ok', at: 3 },
  ]);
  const src = createBridgeSource({ interval: 5, fetchImpl: rec.fn });
  const states = [];
  src.on('discord', (d) => states.push(d.state));
  src.setDiscord(true);
  src.start();
  await pause(60);
  src.stop();
  assert.deepEqual(states, ['no-app', 'ok']);
  assert.ok(rec.calls.every((u) => u.endsWith('?discord=1')));

  // setDiscord(on) mereset memori: state yang sama dikirim lagi.
  src.setDiscord(false);
  src.setDiscord(true);
  const before = rec.calls.length;
  src.start();
  await pause(20);
  src.stop();
  assert.ok(rec.calls.length > before);
  assert.deepEqual(states, ['no-app', 'ok', 'ok']);
});

test('bridge reports missing when Discord is on but helper sends no discord field', async () => {
  const rec = urlRecorder([{ ok: false, reason: 'no-session', at: 1 }]);
  const src = createBridgeSource({ interval: 5, fetchImpl: rec.fn, discord: true });
  const states = [];
  src.on('discord', (d) => states.push(d.state));
  src.start();
  await pause(25);
  src.stop();
  assert.deepEqual(states, ['missing']);
});

// lrclib: fetch dan localStorage palsu.
function withLrclib(routes, fn) {
  const store = new Map();
  const savedLs = globalThis.localStorage;
  const savedFetch = globalThis.fetch;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    calls.push(u);
    const hit = routes.find((r) => u.includes(r.match));
    const body = hit ? hit.body : null;
    const status = hit && hit.status ? hit.status : (body === null ? 404 : 200);
    return { ok: status >= 200 && status < 300, status, headers: new Map(), json: async () => body };
  };
  return fn(calls).finally(() => {
    globalThis.localStorage = savedLs;
    globalThis.fetch = savedFetch;
  });
}

test('fetchLyrics with empty artist searches by title only, never get or lyrics.ovh', async () => {
  await withLrclib([
    { match: '/api/search', body: [
      { trackName: 'Other Song', duration: 200, syncedLyrics: '[00:01.00] wrong' },
      { trackName: 'Mock Title Alpha', duration: 201, syncedLyrics: '[00:01.00] line one\n[00:03.00] line two' },
      { trackName: 'Mock Title Alpha', duration: 260, syncedLyrics: '[00:01.00] far' },
    ] },
  ], async (calls) => {
    const out = await fetchLyrics({ artist: '', title: 'Mock Title Alpha', duration: 200 });
    assert.equal(out.source, 'lrclib-search');
    assert.equal(out.synced, true);
    assert.ok(calls.every((u) => !u.includes('/api/get') && !u.includes('lyrics.ovh')));
    assert.ok(calls[0].includes('/api/search?q=Mock%20Title%20Alpha'));
  });
});

test('fetchLyrics with empty artist and no duration accepts only exact trackName', async () => {
  await withLrclib([
    { match: '/api/search', body: [
      { trackName: 'Mock Title Beta Extended', plainLyrics: 'nope' },
      { trackName: 'mock title beta', plainLyrics: 'yes line' },
    ] },
  ], async () => {
    const out = await fetchLyrics({ artist: '', title: 'Mock Title Beta' });
    assert.equal(out.source, 'lrclib-search');
    assert.equal(out.lines[0].text, 'yes line');
  });
  await withLrclib([
    { match: '/api/search', body: [{ trackName: 'Mock Title Gamma Extended', plainLyrics: 'x' }] },
  ], async () => {
    await assert.rejects(fetchLyrics({ artist: '', title: 'Mock Title Gamma' }));
  });
});

test('fetchLyrics with empty artist and duration returns nothing when no result is within 5 s', async () => {
  await withLrclib([
    { match: '/api/search', body: [{ trackName: 'Mock Title Delta', duration: 300, plainLyrics: 'x' }] },
  ], async () => {
    await assert.rejects(fetchLyrics({ artist: '', title: 'Mock Title Delta', duration: 200 }));
  });
});

test('fetchLyrics still requires a title and keeps the artist path (get first)', async () => {
  await assert.rejects(fetchLyrics({ artist: 'Someone', title: '' }));
  await withLrclib([
    { match: '/api/get', body: { trackName: 'Mock Title Eps', artistName: 'Someone', syncedLyrics: '[00:01.00] a' } },
  ], async (calls) => {
    const out = await fetchLyrics({ artist: 'Someone', title: 'Mock Title Eps', duration: 100 });
    assert.equal(out.source, 'lrclib-get');
    assert.ok(calls[0].includes('/api/get?'));
  });
});
