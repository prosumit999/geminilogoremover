import { build } from 'esbuild';
import { cp, mkdir, rm, readFile, chmod } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const model = 'models/migan_pipeline_v2.onnx';
const expectedHash = '6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b';
const modelHash = createHash('sha256').update(await readFile(model)).digest('hex');
if (modelHash !== expectedHash) throw new Error('Bundled AI model is invalid or corrupted.');

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await cp(model, 'dist/migan_pipeline_v2.onnx');
await cp('src/engine/assets', 'dist/engine/assets', { recursive: true });
for (const file of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) await cp(`node_modules/onnxruntime-web/dist/${file}`, `dist/${file}`);
await build({ entryPoints: { renderer: 'src/renderer/index.js', worker: 'src/worker.js' }, bundle: true, outdir: 'dist', format: 'iife', platform: 'browser', target: 'chrome150', minify: true });

await mkdir('bin', { recursive: true });
const suffix = process.platform === 'win32' ? '.exe' : '';
for (const [name, source] of [['ffmpeg', (await import('ffmpeg-static')).default], ['ffprobe', (await import('ffprobe-static')).default.path]]) { if (!source) throw new Error(`${name} is not available for this platform.`); await cp(source, `bin/${name}${suffix}`); if (process.platform !== 'win32') await chmod(`bin/${name}${suffix}`, 0o755); }
