// Copies MediaPipe's WebAssembly runtime into public/pose/wasm so the camera counter is
// served from this app (no third-party CDN). Runs before every build.
import { copyFileSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/pose/wasm';
mkdirSync(dst, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_nosimd_internal.js', 'vision_wasm_nosimd_internal.wasm']) copyFileSync(`${src}/${f}`, `${dst}/${f}`);
console.log('pose runtime copied');
