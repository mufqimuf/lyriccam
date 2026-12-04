// main.js — wiring UI: kamera → canvas, search lirik, karaoke clock, overlay
import { startCamera } from './camera/camera.js';
import { fetchLyrics } from './lyrics/lrclib.js';
import { parseLrc } from './lyrics/lrcParser.js';
import { KaraokeClock, lyricWindow } from './lyrics/karaoke.js';

const $ = (id) => document.getElementById(id);
const canvas = $('camCanvas');
const overlay = $('lyricsOverlay');
const hint = $('hint');
const statusEl = $('status');
const clockEl = $('clock');
const seekEl = $('seek');

let camera = null;
let clock = null;
let state = { lines: [], synced: false, duration: 0, trackMeta: '' };

// ---- motion graphic overlay (canvas themes) ----
import { createMotion } from './render/motion.js';
import { Recorder } from './record/recorder.js';
import { Share } from './record/share.js';
const motion = createMotion({ theme: 'subtitle' });

function lineProgress(t) {
  const lines = state.lines;
  if (!lines.length) return 0;
  let idx = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i].time <= t) idx = i;
  if (idx < 0) return 0;
  const cur = lines[idx].time;
  const next = idx + 1 < lines.length ? lines[idx + 1].time : cur + 4;
  return Math.max(0, Math.min(1, (t - cur) / Math.max(0.5, next - cur)));
}

function renderMotionFrame(ctx, canvas) {
  const t = clock ? clock.time : 0;
  const idx = state.lines.length
    ? state.lines.reduce((acc, l, i) => (l.time <= t ? i : acc), -1) : -1;
  motion.setLines(state.lines, idx);
  motion.render(ctx, idx >= 0 ? state.lines[idx] : null, lineProgress(t), t);
}

// Fallback loop saat kamera nonaktif: tetap render motion ke canvas
// supaya recording/share punya frame stream walau tanpa kamera.
let fallbackRaf = 0;
function startFallbackLoop() {
  const ctx = canvas.getContext('2d');
  const loop = () => {
    ctx.fillStyle = '#101318';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    renderMotionFrame(ctx, canvas);
    fallbackRaf = requestAnimationFrame(loop);
  };
  loop();
}
startFallbackLoop();

// set theme dari UI
document.querySelectorAll('[data-theme]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.theme;
    document.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('primary', b === btn));
    if (theme === 'dom') {
      overlay.style.display = '';
    } else {
      overlay.style.display = 'none';
      motion.setStyle(theme);
    }
  });
});

// ---- record & share ----
$('btnRecord').addEventListener('click', async () => {
  const btn = $('btnRecord');
  if (btn.dataset.recording === '1') {
    btn.dataset.recording = '';
    btn.textContent = '⏺ Rekam';
    setStatus('Stop rekaman… memproses video…');
    const blob = await Recorder.stop();
    Recorder.download(blob, `lyriccam-${Date.now()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`);
    setStatus(`Video selesai: ${(blob.size / 1e6).toFixed(1)} MB — terunduh. ${Share.isSupported().share ? 'Bisa juga di-share.' : ''}`);
    $('btnShare').disabled = false;
    $('btnShare')._blob = blob;
    return;
  }
  if (!Recorder.isSupported().captureStream || !Recorder.isSupported().mediaRecorder) {
    setStatus('Browser ini tidak support recording (butuh Chrome/Firefox/Safari modern).', true);
    return;
  }
  btn.dataset.recording = '1';
  btn.textContent = '⏹ Stop';
  await Recorder.start(canvas, { fps: 30 });
  setStatus('Merekam… klik Stop untuk selesai (audio lagu: gunakan screen-share tab audio, see README).');
});

$('btnShare').addEventListener('click', async () => {
  const blob = $('btnShare')._blob;
  if (!blob) return;
  const res = await Share.shareVideo(blob, `lyriccam-${Date.now()}.webm`);
  if (res.method === 'download') setStatus('Share tidak tersedia di device ini — file terunduh saja.');
});

function setStatus(msg, isErr = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('err', isErr);
}

// ---------- kamera ----------
$('btnCamera').addEventListener('click', async () => {
  const btn = $('btnCamera');
  btn.disabled = true;
  setStatus('Meminta izin kamera…');
  try {
    camera = await startCamera(canvas, { onFrame: renderMotionFrame });
    cancelAnimationFrame(fallbackRaf); fallbackRaf = 0;
    hint.textContent = '';
    setStatus('Kamera aktif ✅ — cari lirik lalu play.');
  } catch (e) {
    setStatus(`Kamera gagal: ${e.message} (boleh lanjut tanpa kamera)`, true);
  } finally {
    btn.disabled = false;
  }
});

// ---------- search lirik ----------
$('btnSearch').addEventListener('click', async () => {
  const artist = $('inArtist').value.trim();
  const title = $('inTitle').value.trim();
  const duration = parseFloat($('inDuration').value) || null;
  if (!artist || !title) {
    setStatus('Isi artist & judul dulu.', true);
    return;
  }
  $('btnSearch').disabled = true;
  setStatus('Mencari lirik (LRCLIB → lyrics.ovh)…');
  try {
    const res = await fetchLyrics({ artist, title, duration });
    const lines = res.rawLrc ? parseLrc(res.rawLrc) : (res.lines || []);
    if (res.instrumental) {
      state = { lines: [], synced: false, duration: 0, trackMeta: 'Instrumental' };
      renderOverlay({ idx: -1, lines: [] });
      setStatus('Track instrumental — tidak ada lirik.', false);
      return;
    }
    if (!lines.length) {
      setStatus('Tidak ada teks lirik.', true);
      return;
    }
    const dur = res.track?.duration || duration || (lines.length ? lines[lines.length - 1].time + 8 : 0);
    state = {
      lines,
      synced: res.synced,
      duration: dur,
      trackMeta: `${res.track?.artistName || artist} — ${res.track?.trackName || title} | sumber: ${res.source} | ${res.synced ? 'synced' : 'plain (no timestamps)'}`,
    };
    $('trackMeta').textContent = state.trackMeta;
    if (!clock) {
      clock = new KaraokeClock({ duration: dur, onTick: onTick });
    } else {
      clock.setDuration(dur);
    }
    seekEl.max = dur;
    seekEl.value = 0;
    seekEl.disabled = false;
    $('btnPlay').disabled = false;
    $('btnPause').disabled = false;
    renderOverlay({ idx: -1, lines: lines.slice(0, 4) });
    setStatus(res.synced
      ? `Lirik synced ditemukan (${lines.length} baris) — tekan ▶ Play.`
      : 'Hanya plain lyrics (tanpa timestamp) — highlight tidak presisi.', !res.synced);
  } catch (e) {
    setStatus(`Gagal: ${e.message}`, true);
  } finally {
    $('btnSearch').disabled = false;
  }
});

// ---------- playback dummy timer ----------
$('btnPlay').addEventListener('click', () => { clock?.play(); });
$('btnPause').addEventListener('click', () => { clock?.pause(); });
seekEl.addEventListener('input', () => { clock?.seek(parseFloat(seekEl.value)); });

function onTick(t) {
  seekEl.value = t;
  clockEl.textContent = `${t.toFixed(1)} / ${state.duration.toFixed(1)}s`;
  renderOverlay(lyricWindow(state.lines, t));
}

// ---------- overlay karaoke ----------
let renderedSig = '';
function renderOverlay(win) {
  if (!state.synced && state.lines.length) {
    // plain: scroll sederhana tanpa highlight
    overlay.innerHTML = state.lines.slice(0, 6).map((l) =>
      `<div class="lyr-line">${esc(l.text)}</div>`).join('');
    return;
  }
  const sig = `${win.idx}|${win.lines.map((l) => l.time).join(',')}`;
  if (sig === renderedSig) return; // skip DOM churn saat masih di baris sama
  renderedSig = sig;
  if (!win.lines.length) {
    overlay.innerHTML = '';
    return;
  }
  overlay.innerHTML = win.lines.map((l) => {
    const cls = l.time === state.lines[win.idx]?.time && win.idx >= 0 ? 'lyr-line active'
      : win.idx >= 0 && l.time < state.lines[win.idx].time ? 'lyr-line past' : 'lyr-line';
    return `<div class="${cls}">${esc(l.text)}</div>`;
  }).join('');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
