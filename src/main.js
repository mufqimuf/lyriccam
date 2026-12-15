// main.js: wiring UI (kamera, cari lirik, karaoke clock, tema, rekam, share).
// Satu pemilik render loop: kalau kamera nyala, startCamera() yang jalankan rAF
// dan memanggil drawLyrics() lewat onFrame; kalau tidak, fallback loop yang
// menggambar background gelap + lirik. Tidak pernah dua loop sekaligus.
import { startCamera } from './camera/camera.js';
import { fetchLyrics } from './lyrics/lrclib.js';
import { parseLrc, estimateTimes } from './lyrics/lrcParser.js';
import { KaraokeClock, activeLineIndex } from './lyrics/karaoke.js';
import { createMotion } from './render/motion.js';
import { Recorder } from './record/recorder.js';
import { Share } from './record/share.js';

const $ = (id) => document.getElementById(id);
const canvas = $('camCanvas');
const ctx = canvas.getContext('2d');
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
const btnCamera = $('btnCamera');
const btnRecord = $('btnRecord');
const btnShare = $('btnShare');
const recBadge = $('recBadge');
const recTimeEl = $('recTime');

const BG = '#0b0d11';
const motion = createMotion({ theme: 'subtitle' });
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
motion.setReducedMotion(reduceQuery.matches);
reduceQuery.addEventListener('change', (e) => motion.setReducedMotion(e.matches));

let state = { lines: [], synced: false, duration: 0 };
let clock = null;
let camera = null;
let fallbackRaf = 0;
let fallbackOn = false;
let uiPlaying = false;
let recording = false;
let recTimer = 0;
let recStart = 0;
let lastBlob = null;
let lastName = '';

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

// ---------- render ----------

function lineProgress(lines, idx, t) {
  if (idx < 0) return 0;
  const cur = lines[idx].time;
  const next = idx + 1 < lines.length ? lines[idx + 1].time : cur + 4;
  return Math.max(0, Math.min(1, (t - cur) / Math.max(0.5, next - cur)));
}

// Gambar lirik ke ctx. Dipakai oleh camera onFrame dan fallback loop.
function drawLyrics(c) {
  const t = clock ? clock.time : 0;
  const lines = state.lines;
  const idx = activeLineIndex(lines, t);
  motion.setLines(lines, idx);
  motion.render(c, idx >= 0 ? lines[idx] : null, lineProgress(lines, idx, t), t);

  // Deteksi clock yang berhenti sendiri di akhir lagu (tidak ada onTick saat itu).
  const playing = Boolean(clock && clock.playing);
  if (playing !== uiPlaying) {
    updatePlayButton();
    updateClockText(t);
  }
}

function drawFrame(c) {
  if (!camera) {
    c.fillStyle = BG;
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  drawLyrics(c);
}

function startFallback() {
  if (fallbackOn || camera) return;
  fallbackOn = true;
  const loop = () => {
    if (!fallbackOn) return;
    drawFrame(ctx);
    fallbackRaf = requestAnimationFrame(loop);
  };
  loop();
}

function stopFallback() {
  if (!fallbackOn) return;
  fallbackOn = false;
  cancelAnimationFrame(fallbackRaf);
  fallbackRaf = 0;
}

// ---------- kamera ----------

function setCameraButton(on) {
  btnCamera.textContent = on ? 'Matikan kamera' : 'Nyalakan kamera';
  btnCamera.setAttribute('aria-pressed', String(on));
}

btnCamera.addEventListener('click', async () => {
  if (camera) {
    camera.stop();
    camera = null;
    setCameraButton(false);
    startFallback();
    setStatus('Kamera dimatikan. Lirik tetap tampil di canvas.');
    return;
  }
  btnCamera.disabled = true;
  setStatus('Meminta izin kamera...');
  try {
    camera = await startCamera(canvas, { onFrame: drawLyrics });
    stopFallback();
    hint.hidden = true;
    setCameraButton(true);
    setStatus(state.lines.length
      ? 'Kamera aktif. Tekan Putar untuk mulai.'
      : 'Kamera aktif. Cari lirik lalu tekan Putar.');
  } catch (e) {
    camera = null;
    startFallback();
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
      setStatus('Kamera ditolak. Izinkan akses kamera di browser, atau lanjut tanpa kamera.', 'err');
    } else {
      setStatus(`Kamera gagal: ${e && e.message ? e.message : e}. Lanjut tanpa kamera.`, 'err');
    }
  } finally {
    btnCamera.disabled = false;
  }
});

// ---------- lirik ----------

function setLyrics(lines, synced, total, metaText) {
  state = { lines, synced, duration: total };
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
    const label = res.track
      ? `${res.track.artistName || artist} - ${res.track.trackName || title}`
      : `${artist} - ${title}`;
    setLyrics(lines, synced, total,
      `${label} | sumber: ${res.source} | ${synced ? 'synced' : 'estimasi'}`);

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

// ---------- tema ----------

const themeButtons = Array.from(themePicker.querySelectorAll('[data-theme]'));

function setTheme(name, moveFocus = false) {
  motion.setStyle(name);
  for (const b of themeButtons) {
    const on = b.dataset.theme === name;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && moveFocus) b.focus();
  }
}

themeButtons.forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.theme)));

themePicker.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  const cur = Math.max(0, themeButtons.findIndex((b) => b.getAttribute('aria-checked') === 'true'));
  const step = (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 1;
  const next = (cur + step + themeButtons.length) % themeButtons.length;
  setTheme(themeButtons[next].dataset.theme, true);
});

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

setTheme('subtitle');
setCameraButton(false);
setRecordButton(false);
updatePlayButton();
updateClockText(0);
startFallback();
setStatus('Siap.');
