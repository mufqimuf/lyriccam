// faces.js - pelacak letak wajah (MediaPipe face detector) supaya lirik tidak menutupi wajah.
// Hanya mencari letak wajah, tidak mengenali orang; gambar tidak dikirim atau disimpan.
// Dimuat lazy (dynamic import) hanya saat dibutuhkan. Semua kegagalan dilaporkan lewat `error`.

import { drawSource } from '../camera/camera.js';

const BUNDLE_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite';

const SMALL_W = 256;
const DETECT_EVERY_MS = 200; // 5x per detik cukup, gerakan lirik sudah dihaluskan
const KEEP_MS = 1500;

// Kotak wajah dari hasil detektor (koordinat kanvas kecil sw x sh) ke px w x h, dibesarkan
// (atas 25% tinggi, bawah 10% tinggi, samping 10% lebar), lalu dipotong ke kanvas.
export function toFaceRects(detections, sw, sh, w, h) {
  const out = [];
  if (!Array.isArray(detections) || !sw || !sh || !w || !h) return out;
  const kx = w / sw;
  const ky = h / sh;
  for (const d of detections) {
    const b = d && d.boundingBox;
    if (!b) continue;
    const bx = b.originX * kx;
    const by = b.originY * ky;
    const bw = b.width * kx;
    const bh = b.height * ky;
    if (!(bw > 0 && bh > 0)) continue;
    const x0 = Math.max(0, bx - 0.1 * bw);
    const y0 = Math.max(0, by - 0.25 * bh);
    const x1 = Math.min(w, bx + bw + 0.1 * bw);
    const y1 = Math.min(h, by + bh + 0.1 * bh);
    if (x1 <= x0 || y1 <= y0) continue;
    out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  return out;
}

export function createFaceTracker() {
  let det = null;
  let loadPromise = null;
  let smallCanvas = null;
  let smallCtx = null;
  let lastDetectMs = -Infinity;
  let lastSeenMs = -Infinity;
  let boxes = [];
  let keyS = null; // src + ukuran terakhir, kalau berubah boxes di-reset
  let keyW = 0;
  let keyH = 0;

  async function makeDetector(mod, resolver, delegate) {
    return mod.FaceDetector.createFromOptions(resolver, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.5,
    });
  }

  async function doLoad() {
    try {
      const mod = await import(BUNDLE_URL);
      const resolver = await mod.FilesetResolver.forVisionTasks(WASM_URL);
      // CPU lebih cepat dari GPU untuk model sekecil ini (sekitar 14-25 ms vs 33 ms per deteksi)
      try {
        det = await makeDetector(mod, resolver, 'CPU');
      } catch (cpuErr) {
        det = await makeDetector(mod, resolver, 'GPU');
      }
      api.ready = true;
    } catch (err) {
      api.error = (err && err.message) || String(err);
      det = null;
    }
  }

  const api = {
    ready: false,
    error: null,
    load() {
      if (!loadPromise) loadPromise = doLoad();
      return loadPromise;
    },

    /** Kotak wajah (px kanvas w x h) untuk frame ini. Tidak pernah melempar error. */
    update(src, w, h, nowMs) {
      try {
        if (!api.ready || !det || !src || !w || !h) return [];
        if (src !== keyS || w !== keyW || h !== keyH) {
          keyS = src;
          keyW = w;
          keyH = h;
          boxes = [];
          lastDetectMs = -Infinity;
          lastSeenMs = -Infinity;
        }
        if (nowMs - lastDetectMs < DETECT_EVERY_MS || nowMs <= lastDetectMs) return boxes;
        lastDetectMs = nowMs;

        const sh = Math.max(1, Math.round((SMALL_W * h) / w));
        if (!smallCanvas || smallCanvas.width !== SMALL_W || smallCanvas.height !== sh) {
          smallCanvas = document.createElement('canvas');
          smallCanvas.width = SMALL_W;
          smallCanvas.height = sh;
          smallCtx = smallCanvas.getContext('2d');
        }
        smallCtx.clearRect(0, 0, SMALL_W, sh);
        drawSource(smallCtx, src, SMALL_W, sh);
        const res = det.detectForVideo(smallCanvas, nowMs);
        const found = toFaceRects(res && res.detections, SMALL_W, sh, w, h);
        if (found.length) {
          boxes = found;
          lastSeenMs = nowMs;
        } else if (nowMs - lastSeenMs > KEEP_MS) {
          boxes = [];
        }
        return boxes;
      } catch (err) {
        // frame ini dilewati, render lanjut
        return boxes;
      }
    },
  };

  return api;
}
