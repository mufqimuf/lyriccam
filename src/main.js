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

const BG = '#0b0d11';
const DEFAULT_COLOR = 'rgb(60,72,92)';
const FORMATS = { '9:16': { w: 720, h: 1280 }, '4:3': { w: 1280, h: 960 } };
const DEFAULT_FORMAT = '9:16';
const DEFAULT_THEME = 'player-card';
const KEY_THEME = 'lyriccam:theme';
const KEY_FORMAT = 'lyriccam:format';

const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const segmenter = createSegmenter();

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

function emptyTrack() {
  return { title: '', artist: '', duration: 0, art: null, color: DEFAULT_COLOR };
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function setStatus(msg, kind = '') {
  statusEl.textContent = msg;
  statusEl.classList.remove('err', 'warn');
  if (kind === 'err' || kind === 'warn') statusEl.classList.add(kind);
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
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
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
  };

  drawBackground(w, h);
  theme.drawBack(ctx, f);
  if (theme.depth && chkDepth.checked && source && segmenter.ready) {
    segmenter.drawPerson(ctx, source, w, h, performance.now());
  }
  theme.drawFront(ctx, f);
}

// ---------- sumber: kamera / file ----------

function setCameraButton(on) {
  btnCamera.textContent = on ? 'Matikan kamera' : 'Nyalakan kamera';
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
  maybeLoadSegmenter();
}

// Model pemisah orang dimuat sekali, saat dibutuhkan (ada sumber + tema depth + checkbox).
function maybeLoadSegmenter() {
  if (segLoading || segmenter.ready || segmenter.error) return;
  if (!chkDepth.checked || !source || !theme.depth) return;
  segLoading = true;
  setStatus('Memuat model pemisah orang...');
  segmenter.load().then(() => {
    segLoading = false;
    if (segmenter.ready) setStatus('Siap.');
    else setStatus('Efek orang di depan tidak tersedia di browser ini.', 'warn');
  });
}

btnCamera.addEventListener('click', async () => {
  if (source && source.kind === 'camera') {
    setSource(null);
    setStatus('Kamera dimatikan. Lirik tetap tampil di canvas.');
    return;
  }
  btnCamera.disabled = true;
  setStatus('Meminta izin kamera...');
  try {
    const cam = await startCamera();
    setSource(cam);
    setStatus(state.lines.length
      ? 'Kamera aktif. Tekan Putar untuk mulai.'
      : 'Kamera aktif. Cari lirik lalu tekan Putar.');
  } catch (e) {
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
      setStatus('Kamera ditolak. Izinkan akses kamera di browser, atau lanjut tanpa kamera.', 'err');
    } else {
      setStatus(`Kamera gagal: ${e && e.message ? e.message : e}. Lanjut tanpa kamera.`, 'err');
    }
  } finally {
    btnCamera.disabled = false;
  }
});

fileInput.addEventListener('change', async () => {
  const file = fileInput.files && fileInput.files[0];
  fileInput.value = ''; // supaya file yang sama bisa dipilih lagi
  if (!file) return;
  setStatus('Memuat file...');
  try {
    const src = await fileSource(file);
    setSource(src);
    setStatus(state.lines.length
      ? 'File aktif. Tekan Putar untuk mulai.'
      : 'File aktif. Cari lirik lalu tekan Putar.');
  } catch (e) {
    setStatus(`Gagal memuat file: ${e && e.message ? e.message : e}`, 'err');
  }
});

btnClearSource.addEventListener('click', () => {
  if (!source || source.kind !== 'file') return;
  setSource(null);
  setStatus('File dilepas. Lirik tetap tampil di canvas.');
});

chkDepth.addEventListener('change', maybeLoadSegmenter);

// ---------- lirik ----------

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
  seekEl.disabled = !hasLyrics;
  btnPlay.disabled = !hasLyrics;
  trackMetaEl.textContent = metaText;
  if (hasLyrics) hint.hidden = true;
  updatePlayButton();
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

btnSearch.dataset.label = btnSearch.textContent;

searchForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const artist = inArtist.value.trim();
  const title = inTitle.value.trim();
  const duration = parseFloat(inDuration.value) || null;
  if (!artist) {
    setStatus('Isi nama artis dulu.', 'err');
    inArtist.focus();
    return;
  }
  if (!title) {
    setStatus('Isi judul lagu dulu.', 'err');
    inTitle.focus();
    return;
  }

  resetPlayback();
  btnSearch.disabled = true;
  btnSearch.textContent = 'Mencari...';
  setStatus('Mencari lirik...');
  try {
    const res = await fetchLyrics({ artist, title, duration });
    if (res.instrumental) {
      setLyrics([], false, 0, 'Instrumental');
      setStatus('Lagu instrumental, tidak ada lirik.');
      return;
    }

    const synced = Boolean(res.rawLrc);
    const trackDuration = Number(res.track && res.track.duration) || duration || 0;
    const lines = synced ? parseLrc(res.rawLrc) : estimateTimes(res.lines || [], trackDuration);
    if (!lines.length) {
      setLyrics([], false, 0, '');
      setStatus('Tidak ada teks lirik.', 'err');
      return;
    }

    const total = trackDuration || lines[lines.length - 1].time + 8;
    const trackInfo = {
      title: (res.track && res.track.trackName) || title,
      artist: (res.track && res.track.artistName) || artist,
    };
    const label = res.track
      ? `${res.track.artistName || artist} - ${res.track.trackName || title}`
      : `${artist} - ${title}`;
    setLyrics(lines, synced, total,
      `${label} | sumber: ${res.source} | ${synced ? 'synced' : 'estimasi'}`, trackInfo);
    loadArtwork(track, trackInfo.artist, trackInfo.title);

    if (synced) {
      setStatus(`Lirik synced ditemukan (${lines.length} baris). Tekan Putar untuk mulai.`);
    } else {
      setStatus('Lirik tanpa timestamp: waktu diperkirakan rata, geser slider untuk menyesuaikan.', 'warn');
    }
  } catch (e) {
    setStatus(`Lirik tidak ketemu. Cek ejaan artis dan judul. (${e && e.message ? e.message : e})`, 'err');
  } finally {
    btnSearch.disabled = false;
    btnSearch.textContent = btnSearch.dataset.label;
  }
});

// ---------- playback ----------

function updatePlayButton() {
  const playing = Boolean(clock && clock.playing);
  uiPlaying = playing;
  btnPlay.textContent = playing ? 'Jeda' : 'Putar';
  btnPlay.setAttribute('aria-pressed', String(playing));
}

function togglePlay() {
  if (!clock || !state.lines.length) return;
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

const themeButtons = [];
for (const th of THEMES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.dataset.theme = th.id;
  b.textContent = th.label;
  themePicker.appendChild(b);
  themeButtons.push(b);
}

function setTheme(id, moveFocus = false) {
  theme = getTheme(id);
  savePref(KEY_THEME, theme.id);
  markRadio(themeButtons, 'theme', theme.id, moveFocus);
  maybeLoadSegmenter();
}

const formatButtons = Array.from(formatPicker.querySelectorAll('[data-format]'));

function setFormat(fmt, moveFocus = false) {
  if (recording) {
    setStatus('Hentikan rekam dulu untuk mengganti format.', 'warn');
    return;
  }
  const key = FORMATS[fmt] ? fmt : DEFAULT_FORMAT;
  canvas.width = FORMATS[key].w;
  canvas.height = FORMATS[key].h;
  stageEl.dataset.format = key;
  markRadio(formatButtons, 'format', key, moveFocus);
  savePref(KEY_FORMAT, key);
}

bindRadio(themePicker, themeButtons, 'theme', setTheme);
bindRadio(formatPicker, formatButtons, 'format', setFormat);

// ---------- rekam & share ----------

function setRecordButton(on) {
  btnRecord.textContent = on ? 'Stop rekam' : 'Rekam';
  btnRecord.setAttribute('aria-pressed', String(on));
}

function showRecTime() {
  recTimeEl.textContent = fmtTime((Date.now() - recStart) / 1000);
}

async function startRecording() {
  if (!Recorder.isSupported().supported) {
    setStatus('Browser ini tidak mendukung rekam (butuh Chrome, Firefox, atau Safari modern).', 'err');
    return;
  }
  btnRecord.disabled = true;
  try {
    await Recorder.start(canvas, { fps: 30 });
  } catch (e) {
    setRecordButton(false);
    setStatus(`Gagal mulai rekam: ${e && e.message ? e.message : e}`, 'err');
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
  setStatus('Merekam. Tekan Stop rekam untuk selesai. Audio lagu tidak ikut terekam.');
}

async function stopRecording() {
  clearInterval(recTimer);
  recTimer = 0;
  recBadge.hidden = true;
  btnRecord.disabled = true;
  setStatus('Menyimpan video...');
  try {
    const blob = await Recorder.stop();
    lastBlob = blob;
    lastName = `lyriccam-${Date.now()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    Recorder.download(blob, lastName);
    btnShare.disabled = false;
    setStatus(`Video tersimpan (${(blob.size / 1e6).toFixed(1)} MB).`);
  } catch (e) {
    setStatus(`Gagal menyimpan rekaman: ${e && e.message ? e.message : e}`, 'err');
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
      setStatus('Perangkat ini tidak mendukung share, video sudah diunduh.');
    }
  } catch (e) {
    setStatus(`Gagal membagikan: ${e && e.message ? e.message : e}`, 'err');
  }
});

// ---------- init ----------

setFormat(readPref(KEY_FORMAT, Object.keys(FORMATS), DEFAULT_FORMAT));
setTheme(readPref(KEY_THEME, THEMES.map((t) => t.id), DEFAULT_THEME));
setCameraButton(false);
setRecordButton(false);
updatePlayButton();
updateClockText(0);
setStatus('Siap.');
frame();
