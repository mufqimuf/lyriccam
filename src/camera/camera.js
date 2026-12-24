import { t } from '../i18n.js';

// camera.js — sumber video/foto: kamera (getUserMedia) atau file lokal.
// Modul ini TIDAK menggambar dan TIDAK menjalankan rAF. Pemilik render loop ada di main.js.
// Setiap sumber: { kind: 'camera' | 'file', el, mirror, stop() }.

// Kalau ada kamera virtual yang cocok preferLabel (mis. NVIDIA Broadcast), pakai itu.
// Gagal di tahap ini tidak menggagalkan kamera: stream awal dipakai.
async function preferDevice(stream, idealW, idealH, preferLabel) {
  if (!preferLabel || !navigator.mediaDevices.enumerateDevices) return stream;
  const cur = stream.getVideoTracks()[0];
  if (!cur) return stream;
  const curId = cur.getSettings().deviceId;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const pick = devices.find((d) => d.kind === 'videoinput' && preferLabel.test(d.label));
  if (!pick || pick.deviceId === curId) return stream;
  let next;
  try {
    next = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: pick.deviceId }, width: { ideal: idealW }, height: { ideal: idealH } },
      audio: false,
    });
  } catch {
    return stream;
  }
  for (const t of stream.getTracks()) t.stop();
  return next;
}

export async function startCamera({
  facingMode = 'user',
  idealW = 1280,
  idealH = 720,
  preferLabel = /nvidia broadcast/i,
} = {}) {
  let stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: idealW }, height: { ideal: idealH } },
    audio: false,
  });
  try {
    stream = await preferDevice(stream, idealW, idealH, preferLabel);
  } catch {
    /* preferensi perangkat gagal: tetap pakai stream awal */
  }
  const label = (stream.getVideoTracks()[0] && stream.getVideoTracks()[0].label) || '';
  const video = document.createElement('video');
  video.srcObject = stream;
  video.playsInline = true;
  video.muted = true;
  await video.play();

  // tunggu metadata supaya dimensi valid
  if (!video.videoWidth) {
    await new Promise((res) => video.addEventListener('loadedmetadata', res, { once: true }));
  }

  return {
    kind: 'camera',
    el: video,
    mirror: true,
    label,
    stop() {
      for (const t of stream.getTracks()) t.stop();
      video.srcObject = null;
    },
  };
}

export async function fileSource(file) {
  const type = (file && file.type) || '';
  const url = URL.createObjectURL(file);
  try {
    if (type.startsWith('video/')) {
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.src = url;
      await video.play();
      return {
        kind: 'file',
        el: video,
        mirror: false,
        stop() {
          video.pause();
          URL.revokeObjectURL(url);
        },
      };
    }
    if (type.startsWith('image/')) {
      const img = new Image();
      img.src = url;
      await img.decode();
      return {
        kind: 'file',
        el: img,
        mirror: false,
        stop() {
          URL.revokeObjectURL(url);
        },
      };
    }
    throw new Error(t('err.pickFile'));
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

// Cover-fit gambar sumber ke kotak (0,0,w,h). Cermin horizontal jika src.mirror.
export function drawSource(ctx, src, w, h) {
  if (!src || !src.el) return;
  const el = src.el;
  const sw = el.videoWidth || el.naturalWidth || 0;
  const sh = el.videoHeight || el.naturalHeight || 0;
  if (!sw || !sh) return;
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale, dh = sh * scale;
  ctx.save();
  if (src.mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.restore();
}
