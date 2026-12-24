# MediaPipe files

Used by face tracking and by the person in front of the lyrics. They run in the browser, on your device.

These files come from Google MediaPipe, licensed under Apache 2.0 (see `LICENSE`). Their contents are not changed.

| File | Source |
| --- | --- |
| `vision_bundle.js` | `@mediapipe/tasks-vision` 0.10.14, `vision_bundle.mjs` (renamed so every web server sends it as JavaScript) |
| `vision_wasm_internal.js`, `vision_wasm_internal.wasm` | `@mediapipe/tasks-vision` 0.10.14, folder `wasm` |
| `blaze_face_short_range.tflite` | MediaPipe face detector model, float16, version 1 |
| `selfie_segmenter.tflite` | MediaPipe image segmenter model, float16, version 1 |

The build for browsers without WebAssembly SIMD is left out to save about 9 MB.
