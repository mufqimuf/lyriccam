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
