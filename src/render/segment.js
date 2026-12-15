// segment.js — pemisah orang (MediaPipe selfie segmenter) untuk efek "orang di depan lirik".
// Dimuat lazy (dynamic import) hanya saat dibutuhkan. Semua kegagalan dilaporkan lewat `error`.

import { drawSource } from '../camera/camera.js';

const BUNDLE_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

const SMALL_W = 256;
const BLEND_NEW = 0.6;

export function createSegmenter() {
  let seg = null;
  let loadPromise = null;
  let lastTs = -Infinity;

  let smallCanvas = null, smallCtx = null;
  let maskCanvas = null, maskCtx = null;
  let personCanvas = null, personCtx = null;
  let alpha = null;       // Float32Array, nilai alpha ter-blend (panjang sw*sh)
  let haveMask = false;
  let mw = 0, mh = 0;     // ukuran kanvas mask/small saat ini

  function ensureCanvases(w, h) {
    const sh = Math.round(SMALL_W * h / w);
    if (!smallCanvas || smallCanvas.width !== SMALL_W || smallCanvas.height !== sh) {
      smallCanvas = document.createElement('canvas');
      smallCanvas.width = SMALL_W;
      smallCanvas.height = sh;
      smallCtx = smallCanvas.getContext('2d');
      maskCanvas = document.createElement('canvas');
      maskCanvas.width = SMALL_W;
      maskCanvas.height = sh;
      maskCtx = maskCanvas.getContext('2d');
      alpha = new Float32Array(SMALL_W * sh);
      haveMask = false;
      lastTs = -Infinity;
      mw = SMALL_W;
      mh = sh;
    }
    if (!personCanvas || personCanvas.width !== w || personCanvas.height !== h) {
      personCanvas = document.createElement('canvas');
      personCanvas.width = w;
      personCanvas.height = h;
      personCtx = personCanvas.getContext('2d');
    }
  }

  async function makeSegmenter(mod, resolver, delegate) {
    return mod.ImageSegmenter.createFromOptions(resolver, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  }

  async function doLoad() {
    try {
      const mod = await import(BUNDLE_URL);
      const resolver = await mod.FilesetResolver.forVisionTasks(WASM_URL);
      try {
        seg = await makeSegmenter(mod, resolver, 'GPU');
      } catch (gpuErr) {
        seg = await makeSegmenter(mod, resolver, 'CPU');
      }
      api.ready = true;
    } catch (err) {
      api.error = (err && err.message) || String(err);
      seg = null;
    }
  }

  const api = {
    ready: false,
    error: null,
    load() {
      if (!loadPromise) loadPromise = doLoad();
      return loadPromise;
    },

    drawPerson(ctx, src, w, h, nowMs) {
      if (!api.ready || !seg || !src || !w || !h) return;
      try {
        ensureCanvases(w, h);

        // inferensi hanya jika waktu maju; kalau tidak, pakai mask terakhir
        if (nowMs > lastTs) {
          lastTs = nowMs;
          smallCtx.clearRect(0, 0, mw, mh);
          drawSource(smallCtx, src, mw, mh);
          const res = seg.segmentForVideo(smallCanvas, nowMs);
          const masks = res.confidenceMasks || [];
          const mask = masks[masks.length - 1];
          if (mask) {
            const conf = mask.getAsFloat32Array();
            if (conf.length === alpha.length) {
              const img = maskCtx.createImageData(mw, mh);
              const d = img.data;
              for (let i = 0; i < conf.length; i++) {
                const next = conf[i];
                const a = haveMask ? BLEND_NEW * next + (1 - BLEND_NEW) * alpha[i] : next;
                alpha[i] = a;
                d[i * 4] = 255;
                d[i * 4 + 1] = 255;
                d[i * 4 + 2] = 255;
                d[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
              }
              maskCtx.putImageData(img, 0, 0);
              haveMask = true;
            }
          }
          masks.forEach((m) => m && m.close && m.close());
          if (res.close) res.close();
        }
        if (!haveMask) return;

        // orang di kanvas penuh: video/foto di-masking dengan mask lembut
        personCtx.clearRect(0, 0, w, h);
        drawSource(personCtx, src, w, h);
        personCtx.save();
        personCtx.globalCompositeOperation = 'destination-in';
        personCtx.imageSmoothingEnabled = true;
        personCtx.filter = 'blur(2px)';
        personCtx.drawImage(maskCanvas, 0, 0, w, h);
        personCtx.restore();

        ctx.save();
        ctx.drawImage(personCanvas, 0, 0);
        ctx.restore();
      } catch (err) {
        // frame ini dilewati, render lanjut
      }
    },
  };

  return api;
}
