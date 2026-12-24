// main.js: wiring UI (sumber video/foto, cari lirik, karaoke clock, tema, format, rekam, share).
// Satu pemilik render loop: frame() jalan terus lewat rAF. Tiap frame: background,
// theme.drawBack, orang di depan (opsional), theme.drawFront.
import { startCamera, fileSource, drawSource } from './camera/camera.js';
import { fetchLyrics } from './lyrics/lrclib.js';
import { parseLrc, estimateTimes } from './lyrics/lrcParser.js';
import { KaraokeClock, activeLineIndex, wordTimings, activeWordIndex } from './lyrics/karaoke.js';
import { fetchArtwork } from './lyrics/artwork.js';
import { createSegmenter } from './render/segment.js';
import { THEMES, getTheme } from './render/themes/index.js';
import { drawCover } from './render/draw.js';
import { Recorder } from './record/recorder.js';
import { Share } from './record/share.js';
import { createBridgeSource } from './sources/bridge.js';
import { cleanTrack, isTitleOnlyApp } from './sources/cleanTrack.js';
import { createRemote } from './sync/remote.js';
import { createFaceTracker } from './render/faces.js';
import { sanitizeColors, resolveColors, isHardToRead } from './render/colors.js';
import { sanitizePositions, shiftFromPos, shiftRange, createPlacer } from './render/placement.js';
import { t, pickLang, setLang, getLang, onLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const canvas = $('camCanvas');
const ctx = canvas.getContext('2d');
const stageEl = $('stage');
const hint = $('hint');
const statusEl = $('status');
const clockEl = $('clock');
const seekEl = $('seek');
const trackMetaEl = $('trackMeta');
const searchForm = $('searchForm');
const inArtist = $('inArtist');
const inTitle = $('inTitle');
const inDuration = $('inDuration');
const btnSearch = $('btnSearch');
const btnPlay = $('btnPlay');
const themePicker = $('themePicker');
const formatPicker = $('formatPicker');
const chkDepth = $('chkDepth');
const fileInput = $('fileSource');
const btnClearSource = $('btnClearSource');
const btnCamera = $('btnCamera');
const btnRecord = $('btnRecord');
const btnShare = $('btnShare');
const recBadge = $('recBadge');
const recTimeEl = $('recTime');
const chkAuto = $('chkAuto');
const autoStatusEl = $('autoStatus');
const bridgeHelpEl = $('bridgeHelp');
const btnOffsetMinus = $('btnOffsetMinus');
const btnOffsetPlus = $('btnOffsetPlus');
const offsetLabelEl = $('offsetLabel');
const chkDiscord = $('chkDiscord');
const discordStatusEl = $('discordStatus');
const colorList = $('colorList');
const colorWarn = $('colorWarn');
const btnColorReset = $('btnColorReset');
const posX = $('posX');
const posY = $('posY');
const btnPosReset = $('btnPosReset');
const chkAvoid = $('chkAvoid');
const avoidStatusEl = $('avoidStatus');
const langPicker = $('langPicker');
const langButtons = Array.from(langPicker.querySelectorAll('[data-lang]'));

const BG = '#0b0d11';
const DEFAULT_COLOR = 'rgb(60,72,92)';
const FORMATS = { '9:16': { w: 720, h: 1280 }, '16:9': { w: 1280, h: 720 }, '4:3': { w: 1280, h: 960 } };
const DEFAULT_FORMAT = '9:16';
const DEFAULT_THEME = 'player-card';
const KEY_THEME = 'lyriccam:theme';
const KEY_FORMAT = 'lyriccam:format';
const KEY_AUTO = 'lyriccam:auto';
const KEY_OFFSET = 'lyriccam:offset';
const KEY_DISCORD = 'lyriccam:discord';
const KEY_COLORS = 'lyriccam:colors';
const KEY_POSITIONS = 'lyriccam:positions';
const KEY_AVOID = 'lyriccam:avoid';
const KEY_TAB = 'lyriccam:tab';
const KEY_LANG = 'lyriccam:lang';
// Nilai = kunci teks (lihat src/i18n.js).
const AVOID_TEXT = {
  off: 'avoid.off',
  noSource: 'avoid.noSource',
  loading: 'avoid.loading',
  error: 'avoid.error',
  ready: 'avoid.ready',
  wall: 'avoid.wall',
};
const OFFSET_STEP = 0.5;
const OFFSET_LIMIT = 10;

// Bahasa: pilihan tersimpan, kalau tidak ada ikut bahasa browser. Harus sebelum teks UI apa pun ditulis.
setLang(pickLang(readPref(KEY_LANG, ['id', 'en'], null), navigator.language));
applyStaticText();

const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const segmenter = createSegmenter();
const faceTracker = createFaceTracker();
const placer = createPlacer();
let faceLoading = false;
let colorsView = null;      // cache f.colors: { id, src, value }
let colorInputs = new Map(); // key slot -> input warna, untuk baris tema yang sedang tampil
let colorRowsFor = null;     // id tema yang barisnya sudah dibuat

let state = { lines: [], synced: false, duration: 0 };
let clock = null;
let source = null;          // { kind, el, mirror, stop() } atau null
let track = emptyTrack();
let theme = getTheme(DEFAULT_THEME);
let curIdx = -2;            // baris yang kata-katanya sudah dihitung (-2 = belum)
let curWords = [];
let segLoading = false;
let uiPlaying = false;
let recording = false;
let recTimer = 0;
let recStart = 0;
let lastBlob = null;
let lastName = '';
let lyricsReq = 0;          // id permintaan lirik terakhir; hasil permintaan lama dibuang
let autoOn = readPref(KEY_AUTO, ['1', '0'], '1') === '1';
let discordOn = readPref(KEY_DISCORD, ['1', '0'], '0') === '1'; // baca lagu dari bot musik Discord
let discordState = null;    // state terakhir dari helper: ok | no-app | ... | missing (null = belum ada)
let colors = sanitizeColors(readJson(KEY_COLORS), THEMES);       // { themeId: { slot: '#rrggbb' } }
let positions = sanitizePositions(readJson(KEY_POSITIONS), THEMES); // { themeId: { x, y } } -1..1
let avoidOn = readPref(KEY_AVOID, ['1', '0'], '0') === '1';      // lirik menghindari wajah
let offset = readOffset();  // geser sinkron lirik (detik), clamp -10..10
let currentKey = null;      // kunci lagu dari pemutar yang sedang aktif
let loadedKey = null;       // kunci lagu yang lirik-nya termuat dari pemutar (null = bukan)
const bridge = createBridgeSource({ discord: discordOn });

// ---------- mode output OBS (?output / ?obs) dan relay ke Chrome ----------
const params = new URLSearchParams(location.search);
const OUTPUT = params.has('output') || params.has('obs');
const TRANSPARENT = OUTPUT && params.has('transparent');
const FORMAT_PARAM = new Map([['9x16', '9:16'], ['16x9', '16:9'], ['4x3', '4:3']]);
const urlTheme = THEMES.some((t) => t.id === params.get('theme')) ? params.get('theme') : null;
const urlFormat = FORMAT_PARAM.get(params.get('format')) || null;
const urlDepth = ['0', '1'].includes(params.get('depth')) ? params.get('depth') : null;
const remote = createRemote();
let pushTimer = 0;
let cameraState = 'off';    // output: 'ok' | 'denied' | 'error' | 'off'
let cameraLabel = '';

function isFormat(f) {
  return Object.prototype.hasOwnProperty.call(FORMATS, f);
}

function emptyTrack() {
  return { title: '', artist: '', duration: 0, art: null, color: DEFAULT_COLOR };
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Status disimpan sebagai kunci + vars, supaya bisa ditulis ulang saat bahasa berganti.
let statusState = { key: 'st.ready', kind: '', vars: null };

function setStatus(key, kind = '', vars = null) {
  statusState = { key, kind, vars };
  renderStatus();
}

function renderStatus() {
  const { key, kind, vars } = statusState;
  statusEl.textContent = t(key, vars);
  statusEl.classList.remove('err', 'warn');
  if (kind === 'err' || kind === 'warn') statusEl.classList.add(kind);
}

// Ganti teks .lbl di dalam tombol. Ikon dan elemen lain tidak disentuh.
function setLbl(el, key) {
  el.querySelector('.lbl').textContent = t(key);
}

function setIco(el, name) {
  el.querySelector('.ico').dataset.ico = name;
}

// Teks statis (data-i18n*) dari kamus. Elemen yang teksnya dihitung JS diurus di applyLanguage.
function applyStaticText() {
  document.documentElement.lang = getLang();
  document.title = t('doc.title');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const el of document.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

function updateClockText(t) {
  clockEl.textContent = `${fmtTime(t)} / ${fmtTime(state.duration)}`;
}

function readPref(key, valid, fallback) {
  try {
    const v = localStorage.getItem(key);
    return valid.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function savePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
}

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function saveJson(key, value) {
  savePref(key, JSON.stringify(value));
}

// Radio group helpers (role=radio + panah kiri/kanan/atas/bawah).
function markRadio(buttons, key, value, moveFocus = false) {
  for (const b of buttons) {
    const on = b.dataset[key] === value;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && moveFocus) b.focus();
  }
}

function bindRadio(group, buttons, key, pick) {
  buttons.forEach((b) => b.addEventListener('click', () => pick(b.dataset[key], false)));
  group.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const cur = Math.max(0, buttons.findIndex((b) => b.getAttribute('aria-checked') === 'true'));
    const step = (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 1;
    const next = (cur + step + buttons.length) % buttons.length;
    pick(buttons[next].dataset[key], true);
  });
}

// ---------- render ----------

function lineProgress(lines, idx, t) {
  if (idx < 0) return 0;
  const cur = lines[idx].time;
  const next = idx + 1 < lines.length ? lines[idx + 1].time : cur + 4;
  return Math.max(0, Math.min(1, (t - cur) / Math.max(0.5, next - cur)));
}

// Background: sumber video/foto (cover-fit), atau cover art diburamkan, atau warna gelap.
function drawBackground(w, h) {
  if (TRANSPARENT) {
    ctx.clearRect(0, 0, w, h);
  } else {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);
  }
  if (source) {
    drawSource(ctx, source, w, h);
  } else if (track.art) {
    ctx.save();
    ctx.filter = 'blur(40px) brightness(0.45)';
    drawCover(ctx, track.art, -40, -40, w + 80, h + 80);
    ctx.restore();
  }
}

function frame() {
  requestAnimationFrame(frame);
  const w = canvas.width;
  const h = canvas.height;
  const t = clock ? clock.time : 0;
  const lines = state.lines;
  const idx = activeLineIndex(lines, t);
  if (idx !== curIdx) {
    curIdx = idx;
    curWords = idx >= 0 ? wordTimings(lines, idx) : [];
  }

  // Deteksi clock yang berhenti sendiri di akhir lagu (tidak ada onTick saat itu).
  const playing = Boolean(clock && clock.playing);
  if (playing !== uiPlaying) {
    updatePlayButton();
    updateClockText(t);
  }

  const f = {
    w,
    h,
    u: Math.min(w, h) / 100,
    t,
    lines,
    idx,
    line: idx >= 0 ? lines[idx] : null,
    progress: lineProgress(lines, idx, t),
    words: curWords,
    wordIdx: activeWordIndex(curWords, t),
    track,
    playing,
    reduced: reduceQuery.matches,
    hasSource: Boolean(source),
    colors: frameColors(),
  };

  // Penempatan: blok lirik didorong menjauhi wajah (kalau fitur aktif), atau ke posisi manual.
  const block = theme.block ? theme.block(ctx, f) : null;
  if (block) {
    const range = shiftRange(block.bounds, w, h, 2 * f.u);
    const pos = positions[theme.id];
    const home = pos ? shiftFromPos(pos, range) : { x: 0, y: 0 };
    if (avoidActive()) {
      const faces = faceTracker.update(source, w, h, performance.now());
      f.shift = placer.update({ block, faces, home, range, w, h, now: performance.now(), reduced: f.reduced });
    } else {
      f.shift = home;
    }
  } else {
    f.shift = { x: 0, y: 0 };
  }

  drawBackground(w, h);
  theme.drawBack(ctx, f);
  if (depthActive() && segmenter.ready) {
    segmenter.drawPerson(ctx, source, w, h, performance.now());
  }
  theme.drawFront(ctx, f);
}

// ---------- sumber: kamera / file ----------

function setCameraButton(on) {
  setLbl(btnCamera, on ? 'btn.cameraOff' : 'btn.cameraOn');
  btnCamera.setAttribute('aria-pressed', String(on));
}

function syncHint() {
  hint.hidden = Boolean(source) || state.lines.length > 0;
}

// Satu sumber aktif. Mengganti sumber menghentikan yang lama.
function setSource(next) {
  const prev = source;
  source = next;
  if (prev && prev !== next) prev.stop();
  setCameraButton(Boolean(next && next.kind === 'camera'));
  btnClearSource.hidden = !(next && next.kind === 'file');
  syncHint();
  placer.reset();
  maybeLoadSegmenter();
  maybeLoadFaceTracker();
  updateAvoidStatus();
}

// Model pemisah orang dimuat sekali, saat dibutuhkan (ada sumber + tema depth + checkbox).
// Tema lirik-belakang saat "jangan tutupi wajah" menyala tidak perlu pemisah orang (kecuali pelacak gagal).
function maybeLoadSegmenter() {
  if (segLoading || segmenter.ready || segmenter.error) return;
  if (!chkDepth.checked || !source || !theme.depth) return;
  if (avoidOn && theme.avoid && theme.lyricsLayer === 'back' && !faceTracker.error) return;
  segLoading = true;
  setStatus('st.loadingSeg');
  segmenter.load().then(() => {
    segLoading = false;
    if (segmenter.ready) setStatus('st.ready');
    else setStatus('st.segFail', 'warn');
  });
}

btnCamera.addEventListener('click', async () => {
  if (source && source.kind === 'camera') {
    setSource(null);
    setStatus('st.camOff');
    return;
  }
  btnCamera.disabled = true;
  setStatus('st.camRequest');
  try {
    const cam = await startCamera();
    setSource(cam);
    setStatus(state.lines.length ? 'st.camOnLyrics' : 'st.camOnSearch');
  } catch (e) {
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
      setStatus('st.camDenied', 'err');
    } else {
      setStatus('st.camFail', 'err', { msg: e && e.message ? e.message : e });
    }
  } finally {
    btnCamera.disabled = false;
  }
});

fileInput.addEventListener('change', async () => {
  const file = fileInput.files && fileInput.files[0];
  fileInput.value = ''; // supaya file yang sama bisa dipilih lagi
  if (!file) return;
  setStatus('st.fileLoading');
  try {
    const src = await fileSource(file);
    setSource(src);
    setStatus(state.lines.length ? 'st.fileOnLyrics' : 'st.fileOnSearch');
  } catch (e) {
    setStatus('st.fileFail', 'err', { msg: e && e.message ? e.message : e });
  }
});

btnClearSource.addEventListener('click', () => {
  if (!source || source.kind !== 'file') return;
  setSource(null);
  setStatus('st.fileRemoved');
});

chkDepth.addEventListener('change', () => {
  maybeLoadSegmenter();
  scheduleSettingsPush();
});

// ---------- sumber otomatis (helper bridge) ----------

function clampOffset(v) {
  const stepped = Math.round(v / OFFSET_STEP) * OFFSET_STEP;
  return Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, stepped)) || 0;
}

function readOffset() {
  try {
    const v = parseFloat(localStorage.getItem(KEY_OFFSET));
    return Number.isFinite(v) ? clampOffset(v) : 0;
  } catch {
    return 0;
  }
}

function fmtOffset(v) {
  return `${v < 0 ? '-' : '+'}${Math.abs(v).toFixed(1)} ${t('unit.sec')}`;
}

// Pesan status otomatis juga disimpan sebagai kunci + vars.
let autoState = { key: 'auto.off', vars: null };

function setAutoStatus(key, vars = null) {
  autoState = { key, vars };
  renderAutoStatus();
}

function renderAutoStatus() {
  autoStatusEl.textContent = t(autoState.key, autoState.vars);
}

// Lirik dari pemutar sedang diikuti: tombol Putar dan geser dikunci.
function isFollowing() {
  return autoOn && bridge.connected && loadedKey !== null && loadedKey === currentKey;
}

function applyFollowLock() {
  const lock = isFollowing();
  const hasLyrics = state.lines.length > 0;
  btnPlay.disabled = !hasLyrics || lock;
  seekEl.disabled = !hasLyrics || lock;
  for (const el of [btnPlay, seekEl]) {
    if (lock) el.title = t('lock.follow');
    else el.removeAttribute('title');
  }
  updatePlayButton();
}

function pauseIfFollowing() {
  if (isFollowing() && clock && clock.playing) {
    clock.pause();
    updatePlayButton();
  }
}

function setOffset(v) {
  const next = clampOffset(v);
  const delta = next - offset;
  offset = next;
  savePref(KEY_OFFSET, String(offset));
  offsetLabelEl.textContent = fmtOffset(offset);
  if (delta && clock && isFollowing()) clock.seek(clock.time + delta);
  scheduleSettingsPush();
}

// Sinkron ke pemutar: target = posisi pemutar + offset.
function onBridgeTick(t) {
  if (!clock || !isFollowing()) return;
  const dur = state.duration;
  let target = Math.max(0, Number(t.positionSec) + offset);
  if (dur > 0) target = Math.min(target, dur);
  const want = Boolean(t.playing) && !(dur > 0 && target >= dur);
  if (want) {
    if (!clock.playing) {
      clock.seek(target);
      clock.play();
    }
  } else if (clock.playing) {
    clock.pause();
  }
  if (Math.abs(clock.time - target) > 1.0) clock.seek(target);
  updatePlayButton();
}

function trackKeyOf(t) {
  return `${t.rawArtist}\u0000${t.rawTitle}\u0000${t.app}`;
}

// Cadangan untuk browser: artis dari nama channel (VEVO/Topic dibuang), judul tanpa pembersihan artis.
function retryPair(t) {
  return {
    artist: cleanTrack({ artist: t.rawArtist }).artist,
    title: cleanTrack({ title: t.rawTitle }).title,
  };
}

async function onAutoTrack(t) {
  const key = trackKeyOf(t);
  if (key === currentKey) return; // lagu yang sama tidak diambil ulang
  currentKey = key;
  loadedKey = null;
  resetPlayback();
  setLyrics([], false, 0, '');
  setAutoStatus(t.artist ? 'auto.from' : 'auto.fromTitle', { app: t.appLabel, title: t.title, artist: t.artist });
  inArtist.value = t.artist;
  inTitle.value = t.title;
  setStatus('st.searching');
  const duration = t.durationSec || null;

  let outcome = await loadLyrics({ artist: t.artist, title: t.title, duration, origin: 'auto' });
  if (outcome === 'stale' || key !== currentKey) return;

  const alt = isTitleOnlyApp(t.app) ? retryPair(t) : null;
  if ((outcome === 'error' || outcome === 'empty') && alt && alt.artist && alt.title
      && (alt.artist !== t.artist || alt.title !== t.title)) {
    outcome = await loadLyrics({ artist: alt.artist, title: alt.title, duration, origin: 'auto' });
    if (outcome === 'stale' || key !== currentKey) return;
  }

  if (outcome === 'ok') return; // status sudah diisi loadLyrics
  if (outcome === 'instrumental') {
    setStatus('st.instrumental');
    return;
  }
  setStatus('st.notFound', 'err');
}

// ---------- lirik ----------

// Teks meta lagu: string biasa, { key } (kunci teks), atau { label, source, synced } (lirik dari sumber).
let metaSpec = '';

function renderTrackMeta() {
  const m = metaSpec;
  if (typeof m === 'string') trackMetaEl.textContent = m;
  else if (m.key) trackMetaEl.textContent = t(m.key);
  else trackMetaEl.textContent = `${m.label} | ${t('meta.source')}: ${m.source} | ${m.synced ? 'synced' : t('meta.estimate')}`;
}

function setLyrics(lines, synced, total, metaText, trackInfo = null) {
  state = { lines, synced, duration: total };
  curIdx = -2; // paksa hitung ulang kata
  track = trackInfo
    ? { title: trackInfo.title, artist: trackInfo.artist, duration: total, art: null, color: DEFAULT_COLOR }
    : emptyTrack();
  if (!clock) {
    clock = new KaraokeClock({ duration: total, onTick });
  } else {
    clock.pause();
    clock.setDuration(total);
  }
  clock.seek(0); // onTick mengisi seek bar dan teks waktu
  seekEl.max = String(total);
  seekEl.value = '0';
  const hasLyrics = lines.length > 0;
  metaSpec = metaText;
  renderTrackMeta();
  if (hasLyrics) hint.hidden = true;
  applyFollowLock();
}

// Cover album diambil setelah lirik tampil (tidak menahan lirik).
function loadArtwork(target, artist, title) {
  fetchArtwork(artist, title).then((art) => {
    if (!art || track !== target) return;
    target.art = art.image;
    target.color = art.color;
  });
}

function resetPlayback() {
  if (clock) {
    clock.pause();
    clock.seek(0);
  }
  updatePlayButton();
}

// Label tombol cari: kunci disimpan supaya ikut bahasa saat berganti.
let searchLabelKey = 'btn.search';

function setSearchLabel(key) {
  searchLabelKey = key;
  setLbl(btnSearch, key);
}

// Muat lirik untuk satu lagu. origin: 'manual' (form) atau 'auto' (pemutar).
// Return: 'ok' | 'instrumental' | 'empty' | 'error' | 'stale'.
// Hasil dari permintaan yang sudah digantikan permintaan lain (lyricsReq berubah) dibuang.
async function loadLyrics({ artist, title, duration, origin }) {
  const manual = origin === 'manual';
  const req = ++lyricsReq;
  if (manual) loadedKey = null; // pencarian manual melepas ikatan ke pemutar
  let res;
  try {
    res = await fetchLyrics({ artist, title, duration });
  } catch (e) {
    if (req !== lyricsReq) return 'stale';
    if (manual) setStatus('st.manualFail', 'err', { msg: e && e.message ? e.message : e });
    return 'error';
  }
  if (req !== lyricsReq) return 'stale';

  if (res.instrumental) {
    setLyrics([], false, 0, { key: 'meta.instrumental' });
    if (manual) setStatus('st.instrumental');
    return 'instrumental';
  }

  const synced = Boolean(res.rawLrc);
  const trackDuration = Number(res.track && res.track.duration) || duration || 0;
  const lines = synced ? parseLrc(res.rawLrc) : estimateTimes(res.lines || [], trackDuration);
  if (!lines.length) {
    setLyrics([], false, 0, '');
    if (manual) setStatus('st.noText', 'err');
    return 'empty';
  }

  const total = trackDuration || lines[lines.length - 1].time + 8;
  const trackInfo = {
    title: (res.track && res.track.trackName) || title,
    artist: (res.track && res.track.artistName) || artist,
  };
  const label = res.track
    ? `${res.track.artistName || artist} - ${res.track.trackName || title}`
    : `${artist} - ${title}`;
  loadedKey = manual ? null : currentKey; // set sebelum setLyrics supaya kunci tombol benar
  setLyrics(lines, synced, total, { label, source: res.source, synced }, trackInfo);
  loadArtwork(track, trackInfo.artist, trackInfo.title);

  if (manual) {
    if (synced) {
      setStatus('st.syncedFound', '', { n: lines.length });
    } else {
      setStatus('st.plainManual', 'warn');
    }
  } else if (synced) {
    setStatus('st.followReady');
  } else {
    setStatus('st.plainAuto', 'warn');
  }
  return 'ok';
}

searchForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const artist = inArtist.value.trim();
  const title = inTitle.value.trim();
  const duration = parseFloat(inDuration.value) || null;
  if (!artist) {
    setStatus('st.needArtist', 'err');
    inArtist.focus();
    return;
  }
  if (!title) {
    setStatus('st.needTitle', 'err');
    inTitle.focus();
    return;
  }

  resetPlayback();
  btnSearch.disabled = true;
  setSearchLabel('btn.searching');
  setStatus('st.searching');
  try {
    await loadLyrics({ artist, title, duration, origin: 'manual' });
  } finally {
    btnSearch.disabled = false;
    setSearchLabel('btn.search');
  }
});

// ---------- playback ----------

function updatePlayButton() {
  const playing = Boolean(clock && clock.playing);
  uiPlaying = playing;
  setLbl(btnPlay, playing ? 'btn.pause' : 'btn.play');
  setIco(btnPlay, playing ? 'pause' : 'play');
  btnPlay.setAttribute('aria-pressed', String(playing));
}

function togglePlay() {
  if (!clock || !state.lines.length || isFollowing()) return;
  if (clock.playing) clock.pause();
  else clock.play();
  updatePlayButton();
}

function onTick(t) {
  seekEl.value = String(t);
  updateClockText(t);
}

btnPlay.addEventListener('click', togglePlay);

seekEl.addEventListener('input', () => {
  if (clock) clock.seek(parseFloat(seekEl.value) || 0);
});

// Spasi = play/pause, kecuali kalau fokus ada di input, tombol, atau select.
document.addEventListener('keydown', (e) => {
  if (OUTPUT) return;
  if (e.key !== ' ' && e.code !== 'Space') return;
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target;
  const tag = el && el.tagName ? el.tagName : '';
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
  if (el && el.isContentEditable) return;
  if (btnPlay.disabled) return;
  e.preventDefault();
  togglePlay();
});

// ---------- tema & format ----------

// Contoh kecil per tema, digambar sekali oleh kode temanya sendiri (warna bawaan, tanpa gerak).
function drawThemeThumb(th) {
  const w = 320;
  const h = 240;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  g.fillStyle = '#39465c';
  g.fillRect(0, 0, w, h);
  const lines = ['thumb.l1', 'thumb.l2', 'thumb.l3'].map((key, i) => ({ time: i * 4, text: t(key) }));
  const words = wordTimings(lines, 1);
  const f = {
    w, h, u: 3.4, t: 7, lines, idx: 1, line: lines[1], progress: 0.75,
    words, wordIdx: words.length - 1,
    track: { title: t('color.songTitle'), artist: t('field.artist'), duration: 12, art: null, color: 'rgb(94,112,143)' },
    playing: true, reduced: true, hasSource: true,
    colors: resolveColors(th, {}), shift: { x: 0, y: 0 },
  };
  th.drawBack(g, f);
  th.drawFront(g, f);
  return c;
}

const themeButtons = [];
for (const th of THEMES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.dataset.theme = th.id;
  if (!OUTPUT) b.append(drawThemeThumb(th));
  const lbl = document.createElement('span');
  lbl.className = 'lbl';
  lbl.textContent = t(th.label);
  b.append(lbl);
  themePicker.appendChild(b);
  themeButtons.push(b);
}

function setTheme(id, moveFocus = false) {
  theme = getTheme(id);
  savePref(KEY_THEME, theme.id);
  markRadio(themeButtons, 'theme', theme.id, moveFocus);
  placer.reset();
  renderColorUi();
  renderPosUi();
  maybeLoadSegmenter();
  maybeLoadFaceTracker();
  updateAvoidStatus();
  scheduleSettingsPush();
}

const formatButtons = Array.from(formatPicker.querySelectorAll('[data-format]'));

function setFormat(fmt, moveFocus = false) {
  if (recording) {
    setStatus('st.noRecFormat', 'warn');
    return;
  }
  const key = FORMATS[fmt] ? fmt : DEFAULT_FORMAT;
  canvas.width = FORMATS[key].w;
  canvas.height = FORMATS[key].h;
  stageEl.dataset.format = key;
  markRadio(formatButtons, 'format', key, moveFocus);
  savePref(KEY_FORMAT, key);
  placer.reset();
  scheduleSettingsPush();
}

bindRadio(themePicker, themeButtons, 'theme', setTheme);
bindRadio(formatPicker, formatButtons, 'format', setFormat);

setSearchLabel(searchLabelKey);
markRadio(langButtons, 'lang', getLang());
bindRadio(langPicker, langButtons, 'lang', setLangUi);
onLang(applyLanguage);

// ---------- tab pengaturan ----------

const tabButtons = Array.from($('tabs').querySelectorAll('[role="tab"]'));

// Setengah layar yang tinggi hanya punya dua tab (lihat CSS), jadi tab yang tersembunyi diarahkan ke pasangannya.
const twoTabs = window.matchMedia('(max-width: 1399px) and (min-height: 880px)');
const TAB_PAIR = { Cari: 'Lagu', Obs: 'Lagu', Tulisan: 'Tema' };
let currentTab = 'Lagu';

function visibleTabs() {
  return twoTabs.matches ? tabButtons.filter((b) => !TAB_PAIR[b.dataset.tab]) : tabButtons;
}

function setTab(name, moveFocus = false) {
  currentTab = name;
  if (twoTabs.matches) name = TAB_PAIR[name] || name;
  setLbl($('tabTema'), twoTabs.matches ? 'tab.look' : 'tab.theme');
  for (const b of tabButtons) {
    const on = b.dataset.tab === name;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    $(b.getAttribute('aria-controls')).classList.toggle('is-on', on);
    if (on && moveFocus) b.focus();
  }
  savePref(KEY_TAB, currentTab);
}

tabButtons.forEach((b) => {
  b.addEventListener('click', () => setTab(b.dataset.tab));
  b.addEventListener('keydown', (e) => {
    const tabs = visibleTabs();
    const i = tabs.indexOf(b);
    const n = tabs.length;
    const to = { ArrowLeft: (i - 1 + n) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setTab(tabs[to].dataset.tab, true);
  });
});
twoTabs.addEventListener('change', () => setTab(currentTab));
setTab(readPref(KEY_TAB, tabButtons.map((b) => b.dataset.tab), 'Lagu'));

// ---------- warna tulisan, posisi lirik, dan hindari wajah ----------

// Warna final tema aktif. Dihitung ulang hanya saat tema atau isian warna berubah.
function frameColors() {
  if (!colorsView || colorsView.id !== theme.id || colorsView.src !== colors) {
    colorsView = { id: theme.id, src: colors, value: resolveColors(theme, colors) };
  }
  return colorsView.value;
}

function hasColorOverride(key) {
  const mine = colors[theme.id];
  return Boolean(mine) && Object.prototype.hasOwnProperty.call(mine, key);
}

function commitColors(next, push = true) {
  colors = sanitizeColors(next, THEMES);
  saveJson(KEY_COLORS, colors);
  renderColorUi();
  if (push) scheduleSettingsPush();
}

function setColorSlot(key, hex) {
  commitColors({ ...colors, [theme.id]: { ...(colors[theme.id] || {}), [key]: hex } });
}

// Baris warna dibuat ulang hanya saat tema berganti. Saat isian berubah, cuma nilainya yang disinkron
// supaya kontrol yang sedang dipakai tidak ikut dibangun ulang.
function renderColorUi() {
  if (colorRowsFor !== theme.id) {
    colorRowsFor = theme.id;
    colorInputs = new Map();
    colorList.replaceChildren();
    for (const slot of theme.colors) {
      const row = document.createElement('div');
      row.className = 'color-row';
      const id = `color-${theme.id}-${slot.key}`;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = t(slot.label);
      const input = document.createElement('input');
      input.type = 'color';
      input.id = id;
      input.addEventListener('input', () => setColorSlot(slot.key, input.value));
      row.append(label, input);
      colorList.appendChild(row);
      colorInputs.set(slot.key, input);
    }
  }
  const shown = frameColors();
  for (const slot of theme.colors) {
    const el = colorInputs.get(slot.key);
    if (el && el.value !== shown[slot.key]) el.value = shown[slot.key];
  }
  const over = theme.colors.filter((s) => hasColorOverride(s.key));
  const hard = over.filter((s) => isHardToRead(s, shown[s.key]));
  colorWarn.hidden = hard.length === 0;
  colorWarn.textContent = hard.length ? t('color.warn', { list: hard.map((s) => t(s.label)).join(', ') }) : '';
  btnColorReset.disabled = over.length === 0;
}

btnColorReset.addEventListener('click', () => commitColors({ ...colors, [theme.id]: undefined }));

function commitPositions(next, push = true) {
  positions = sanitizePositions(next, THEMES);
  saveJson(KEY_POSITIONS, positions);
  renderPosUi();
  if (push) scheduleSettingsPush();
}

function renderPosUi() {
  const p = positions[theme.id] || { x: 0, y: 0 };
  const vx = String(Math.round(p.x * 100));
  const vy = String(Math.round(p.y * 100));
  if (posX.value !== vx) posX.value = vx;
  if (posY.value !== vy) posY.value = vy;
  // Posisi otomatis: slider dikunci. Tetap bisa digeser kalau tema tidak ikut pindah atau pelacak gagal.
  const auto = Boolean(avoidOn && theme.avoid && !faceTracker.error);
  posX.disabled = auto;
  posY.disabled = auto;
  btnPosReset.disabled = auto || !positions[theme.id];
}

function onPosInput() {
  commitPositions({ ...positions, [theme.id]: { x: Number(posX.value) / 100, y: Number(posY.value) / 100 } });
}
posX.addEventListener('input', onPosInput);
posY.addEventListener('input', onPosInput);
btnPosReset.addEventListener('click', () => commitPositions({ ...positions, [theme.id]: undefined }));

// Hindari wajah: dipakai frame() kalau pelacak sudah siap dan tema bisa bergerak.
function avoidActive() {
  return avoidOn && theme.avoid && faceTracker.ready;
}

// Orang di depan lirik: tidak dipakai saat lirik di belakang orang dan wajah sedang dilacak.
function depthActive() {
  return Boolean(theme.depth && chkDepth.checked && source && !(avoidActive() && theme.lyricsLayer === 'back'));
}

// Pelacak wajah dimuat sekali, saat dibutuhkan (hindari wajah menyala, ada sumber, tema bisa bergerak).
function maybeLoadFaceTracker() {
  if (faceLoading || faceTracker.ready || faceTracker.error) return;
  if (!avoidOn || !source || !theme.avoid) return;
  faceLoading = true;
  faceTracker.load().then(() => {
    faceLoading = false;
    if (faceTracker.error) maybeLoadSegmenter();
    updateAvoidStatus();
  });
  updateAvoidStatus();
}

function updateAvoidStatus() {
  let msg;
  if (!avoidOn) msg = AVOID_TEXT.off;
  else if (!theme.avoid) msg = AVOID_TEXT.wall;
  else if (!source) msg = AVOID_TEXT.noSource;
  else if (faceTracker.error) msg = AVOID_TEXT.error;
  else if (faceTracker.ready) msg = AVOID_TEXT.ready;
  else msg = AVOID_TEXT.loading;
  const text = t(msg);
  if (avoidStatusEl.textContent !== text) avoidStatusEl.textContent = text;
  chkAvoid.checked = avoidOn;
  renderPosUi();
}

function setAvoid(on, push = true) {
  avoidOn = on;
  savePref(KEY_AVOID, on ? '1' : '0');
  placer.reset();
  maybeLoadFaceTracker();
  maybeLoadSegmenter();
  updateAvoidStatus();
  if (push) scheduleSettingsPush();
}

chkAvoid.addEventListener('change', () => setAvoid(chkAvoid.checked));

// ---------- rekam & share ----------

function setRecordButton(on) {
  setLbl(btnRecord, on ? 'btn.stopRec' : 'btn.record');
  btnRecord.setAttribute('aria-pressed', String(on));
}

function showRecTime() {
  recTimeEl.textContent = fmtTime((Date.now() - recStart) / 1000);
}

async function startRecording() {
  if (!Recorder.isSupported().supported) {
    setStatus('st.noRecSupport', 'err');
    return;
  }
  btnRecord.disabled = true;
  try {
    await Recorder.start(canvas, { fps: 30 });
  } catch (e) {
    setRecordButton(false);
    setStatus('st.recFail', 'err', { msg: e && e.message ? e.message : e });
    return;
  } finally {
    btnRecord.disabled = false;
  }
  recording = true;
  setRecordButton(true);
  recStart = Date.now();
  showRecTime();
  recBadge.hidden = false;
  recTimer = setInterval(showRecTime, 500);
  setStatus('st.recording');
}

async function stopRecording() {
  clearInterval(recTimer);
  recTimer = 0;
  recBadge.hidden = true;
  btnRecord.disabled = true;
  setStatus('st.saving');
  try {
    const blob = await Recorder.stop();
    lastBlob = blob;
    lastName = `lyriccam-${Date.now()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    Recorder.download(blob, lastName);
    btnShare.hidden = false;
    setStatus('st.saved', '', { mb: (blob.size / 1e6).toFixed(1) });
  } catch (e) {
    setStatus('st.saveFail', 'err', { msg: e && e.message ? e.message : e });
  } finally {
    recording = false;
    setRecordButton(false);
    btnRecord.disabled = false;
  }
}

btnRecord.addEventListener('click', () => {
  if (recording) stopRecording();
  else startRecording();
});

btnShare.addEventListener('click', async () => {
  if (!lastBlob) return;
  try {
    const res = await Share.shareVideo(lastBlob, lastName);
    if (res.aborted) return;
    if (res.method === 'download') {
      setStatus('st.shareDownload');
    }
  } catch (e) {
    setStatus('st.shareFail', 'err', { msg: e && e.message ? e.message : e });
  }
});

// ---------- sinkron pengaturan & status (Chrome <-> output OBS) ----------

// Pengaturan dari halaman kontrol. Digabung ke satu kiriman (150 ms) supaya init tidak kirim berkali-kali.
// Di mode output tidak ada yang dikirim, supaya tidak terjadi gema.
function scheduleSettingsPush() {
  if (OUTPUT) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    remote.pushSettings({
      theme: theme.id,
      format: stageEl.dataset.format,
      depth: chkDepth.checked ? 1 : 0,
      offset,
      autoDetect: autoOn,
      discord: discordOn,
      colors,
      positions,
      avoid: avoidOn,
      lang: getLang(),
      v: 1,
    });
  }, 150);
}

// Terapkan pengaturan dari Chrome. Parameter URL menang dan mengunci field tersebut.
function applyRemote(s) {
  if (!s || typeof s !== 'object') return;
  // Bahasa dari Chrome. Di output tidak disimpan ke localStorage.
  if (s.lang === 'id' || s.lang === 'en') setLang(s.lang);
  if (!urlTheme && THEMES.some((t) => t.id === s.theme) && s.theme !== theme.id) setTheme(s.theme);
  if (!urlFormat && isFormat(s.format) && s.format !== stageEl.dataset.format) setFormat(s.format);
  if (urlDepth === null && (s.depth === 0 || s.depth === 1)) {
    const want = s.depth === 1;
    if (want !== chkDepth.checked) {
      chkDepth.checked = want;
      maybeLoadSegmenter();
    }
  }
  if (typeof s.offset === 'number' && Number.isFinite(s.offset) && clampOffset(s.offset) !== offset) {
    setOffset(s.offset);
  }
  if (typeof s.autoDetect === 'boolean' && s.autoDetect !== autoOn) setAuto(s.autoDetect);
  if (typeof s.discord === 'boolean' && s.discord !== discordOn) setDiscord(s.discord);
  if (s.colors !== undefined) {
    const next = sanitizeColors(s.colors, THEMES);
    if (JSON.stringify(next) !== JSON.stringify(colors)) commitColors(next, false);
  }
  if (s.positions !== undefined) {
    const next = sanitizePositions(s.positions, THEMES);
    if (JSON.stringify(next) !== JSON.stringify(positions)) commitPositions(next, false);
  }
  if (typeof s.avoid === 'boolean' && s.avoid !== avoidOn) setAvoid(s.avoid, false);
}

function applyUrlOverrides() {
  if (urlTheme) setTheme(urlTheme);
  if (urlFormat) setFormat(urlFormat);
  if (urlDepth !== null) {
    chkDepth.checked = urlDepth === '1';
    maybeLoadSegmenter();
  }
}

function buildStatus() {
  const seg = segmenter.ready ? 'ready' : segmenter.error ? 'error' : segLoading ? 'loading' : 'off';
  const title = track.title ? (track.artist ? `${track.title} - ${track.artist}` : track.title) : '';
  return {
    camera: cameraState,
    cameraLabel,
    theme: theme.id,
    format: stageEl.dataset.format,
    segmenter: seg,
    track: title,
  };
}

// Mode output OBS: kamera jalan sendiri, pengaturan diikuti dari Chrome, status dikirim balik.
async function startOutput() {
  applyRemote(await remote.pullSettings());
  applyUrlOverrides();
  try {
    const cam = await startCamera();
    setSource(cam);
    cameraState = 'ok';
    cameraLabel = cam.label || '';
  } catch (e) {
    cameraState = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : 'error';
  }
  remote.pushStatus(buildStatus());
  setInterval(async () => {
    applyRemote(await remote.pullSettings());
  }, 1000);
  setInterval(() => {
    remote.pushStatus(buildStatus());
  }, 2000);
}

// Mode normal: tampilkan status output OBS dan URL-nya.
// Status output OBS terakhir (dari poll), supaya bisa ditulis ulang saat bahasa berganti.
let obsState = null;

function renderObsStatus() {
  const st = obsState;
  let msg;
  if (!st || Date.now() - st.at > 6000) {
    msg = t('obs.none');
  } else {
    const d = st.data;
    let cam;
    if (d.camera === 'ok') cam = d.cameraLabel || t('cam.on');
    else if (d.camera === 'denied') cam = t('cam.denied');
    else if (d.camera === 'error') cam = t('cam.error');
    else cam = t('cam.off');
    const themeEntry = THEMES.find((x) => x.id === d.theme);
    msg = t('obs.active', { cam, theme: themeEntry ? t(themeEntry.label) : d.theme });
  }
  const obsStatusEl = $('obsStatus');
  if (obsStatusEl.textContent !== msg) obsStatusEl.textContent = msg;
}

function startObsPanel() {
  const obsUrlEl = $('obsUrl');
  const btnCopyObs = $('btnCopyObs');
  obsUrlEl.value = `${location.origin}/?output`;
  btnCopyObs.addEventListener('click', async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(obsUrlEl.value);
      ok = true;
    } catch {
      obsUrlEl.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }
    setLbl(btnCopyObs, ok ? 'btn.copied' : 'btn.copyFail');
    setTimeout(() => { setLbl(btnCopyObs, 'btn.copyUrl'); }, 1500);
  });
  const poll = async () => {
    obsState = await remote.pullStatus();
    renderObsStatus();
  };
  poll();
  setInterval(poll, 2000);
  scheduleSettingsPush();
}

// Semua teks yang dihitung JS ditulis ulang dengan bahasa aktif. Dipanggil tiap bahasa berganti.
function applyLanguage() {
  applyStaticText();
  markRadio(langButtons, 'lang', getLang());
  renderStatus();
  renderAutoStatus();
  renderTrackMeta();
  setTab(currentTab);
  for (const b of themeButtons) {
    const th = getTheme(b.dataset.theme);
    setLbl(b, th.label);
    if (!OUTPUT) b.querySelector('canvas').replaceWith(drawThemeThumb(th));
  }
  setCameraButton(Boolean(source && source.kind === 'camera'));
  setRecordButton(recording);
  setLbl(btnSearch, searchLabelKey);
  updatePlayButton();
  offsetLabelEl.textContent = fmtOffset(offset);
  colorRowsFor = null; // label baris warna dibuat ulang
  renderColorUi();
  updateAvoidStatus();
  refreshDiscordUi();
  applyFollowLock();
  renderObsStatus();
}

// Pilih bahasa dari tombol ID / EN. Di mode output tidak disimpan: bahasa ikut pengaturan dari Chrome.
function setLangUi(lang, moveFocus = false) {
  setLang(lang);
  if (!OUTPUT) savePref(KEY_LANG, getLang());
  markRadio(langButtons, 'lang', getLang(), moveFocus);
  scheduleSettingsPush();
}

// ---------- init ----------

setFormat(readPref(KEY_FORMAT, Object.keys(FORMATS), DEFAULT_FORMAT));
setTheme(readPref(KEY_THEME, THEMES.map((t) => t.id), DEFAULT_THEME));
setCameraButton(false);
setRecordButton(false);
updatePlayButton();
updateClockText(0);
setStatus('st.ready');

// ---------- sumber otomatis: wiring helper bridge ----------

bridge.on('status', ({ connected }) => {
  if (!autoOn) return;
  if (connected) {
    setAutoStatus('auto.connected');
    bridgeHelpEl.hidden = true;
  } else {
    setAutoStatus('auto.helperDown');
    bridgeHelpEl.hidden = false;
    pauseIfFollowing();
  }
  applyFollowLock();
  refreshDiscordUi();
});
bridge.on('idle', () => {
  if (!autoOn) return;
  setAutoStatus('auto.idle');
  pauseIfFollowing();
});
bridge.on('track', (t) => {
  if (autoOn) onAutoTrack(t);
});
bridge.on('tick', (t) => {
  if (autoOn) onBridgeTick(t);
});
bridge.on('discord', ({ state }) => {
  discordState = state;
  refreshDiscordUi();
});

// Teks status Discord. Kunci: autoOff | off | helper | starting | state dari helper.
const DISCORD_TEXT = {
  autoOff: 'discord.autoOff',
  off: 'discord.off',
  helper: 'discord.helper',
  starting: 'discord.starting',
  'no-app': 'discord.no-app',
  minimized: 'discord.minimized',
  'no-chat': 'discord.no-chat',
  'no-track': 'discord.no-track',
  ok: 'discord.ok',
  error: 'discord.error',
  missing: 'discord.missing',
};

// Checkbox Discord hanya aktif kalau Deteksi otomatis menyala.
function refreshDiscordUi() {
  chkDiscord.checked = discordOn;
  chkDiscord.disabled = !autoOn;
  let key;
  if (!autoOn) key = 'autoOff';
  else if (!discordOn) key = 'off';
  else if (!bridge.connected) key = 'helper';
  else key = discordState || 'starting';
  discordStatusEl.textContent = t(DISCORD_TEXT[key] || DISCORD_TEXT.error);
}

function setDiscord(on) {
  discordOn = on;
  savePref(KEY_DISCORD, on ? '1' : '0');
  discordState = null;
  bridge.setDiscord(on);
  refreshDiscordUi();
  scheduleSettingsPush();
}

chkDiscord.addEventListener('change', () => setDiscord(chkDiscord.checked));

// Dipakai checkbox Deteksi otomatis dan juga pengaturan dari output OBS.
function setAuto(on) {
  autoOn = on;
  chkAuto.checked = on;
  savePref(KEY_AUTO, autoOn ? '1' : '0');
  lyricsReq++; // batalkan hasil lirik otomatis yang masih jalan
  currentKey = null;
  loadedKey = null;
  if (autoOn) {
    setAutoStatus('auto.searching');
    bridgeHelpEl.hidden = false;
    bridge.start();
  } else {
    bridge.stop();
    setAutoStatus('auto.off');
    bridgeHelpEl.hidden = true;
  }
  applyFollowLock();
  refreshDiscordUi();
  scheduleSettingsPush();
}

chkAuto.addEventListener('change', () => setAuto(chkAuto.checked));

btnOffsetMinus.addEventListener('click', () => setOffset(offset - OFFSET_STEP));
btnOffsetPlus.addEventListener('click', () => setOffset(offset + OFFSET_STEP));

chkAuto.checked = autoOn;
refreshDiscordUi();
offsetLabelEl.textContent = fmtOffset(offset);
if (autoOn) {
  setAutoStatus('auto.searching');
  bridge.start();
} else {
  setAutoStatus('auto.off');
  bridgeHelpEl.hidden = true;
}
applyFollowLock();
if (OUTPUT) startOutput();
else startObsPanel();
frame();
