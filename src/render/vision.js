// vision.js - file MediaPipe yang ikut di repo (vendor/mediapipe), jadi tidak perlu internet.

const file = (name) => new URL(`../../vendor/mediapipe/${name}`, import.meta.url).href;

export const FACE_MODEL_URL = file('blaze_face_short_range.tflite');
export const PERSON_MODEL_URL = file('selfie_segmenter.tflite');

/** Modul MediaPipe + lokasi wasm-nya. Melempar error kalau gagal dimuat. */
export async function loadVision() {
  const mod = await import(file('vision_bundle.js'));
  const resolver = {
    wasmLoaderPath: file('vision_wasm_internal.js'),
    wasmBinaryPath: file('vision_wasm_internal.wasm'),
  };
  return { mod, resolver };
}
