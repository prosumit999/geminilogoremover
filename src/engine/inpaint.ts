import * as ort from 'onnxruntime-web';
const modelUrls = { migan: new URL('./migan_pipeline_v2.onnx', self.location.href).href } as const;
import { detectWithPlayer } from './player';
import { selectionToPixels, type PixelRegion, type SelectionRegion } from './selection';

const modelSize = 512;
const maskThreshold = 0.025;
const maskPadding = 3;
const maxThreads = 4;
type ModelName = keyof typeof modelUrls;
interface Mask { region: PixelRegion; pixels: Uint8Array; }
let activeSession: { model: ModelName; promise: Promise<ort.InferenceSession> } | undefined;

async function getSession(model: ModelName) {
  if (activeSession?.model === model) return activeSession.promise;
  if (activeSession) {
    const previous = activeSession;
    activeSession = undefined;
    try { await (await previous.promise).release(); } catch { /* Previous session failed. */ }
  }
  ort.env.wasm.wasmPaths = new URL('./', self.location.href).href;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(navigator.hardwareConcurrency || 1, maxThreads) : 1;
  const entry = { model, promise: ort.InferenceSession.create(modelUrls[model], { executionProviders: ['wasm'] }) };
  activeSession = entry;
  try { return await entry.promise; }
  catch (error) { if (activeSession === entry) activeSession = undefined; throw error; }
}

function alphaMask(region: PixelRegion, alphaMap: Float32Array): Mask {
  const { width, height } = region;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (Math.abs(alphaMap[y * width + x]) <= maskThreshold) continue;
    for (let dy = -maskPadding; dy <= maskPadding; dy++) for (let dx = -maskPadding; dx <= maskPadding; dx++) {
      const px = x + dx, py = y + dy;
      if (px >= 0 && px < width && py >= 0 && py < height) pixels[py * width + px] = 1;
    }
  }
  return { region, pixels };
}

async function createMask(context: OffscreenCanvasRenderingContext2D, selection?: SelectionRegion): Promise<Mask | null> {
  const { width, height } = context.canvas;
  if (selection) {
    const region = selectionToPixels(selection, width, height);
    return { region, pixels: new Uint8Array(region.width * region.height).fill(1) };
  }
  const detection = await detectWithPlayer(context.getImageData(0, 0, width, height));
  if (!detection.detected) return null;
  return alphaMask({ ...detection.position, width: detection.size, height: detection.size }, detection.alphaMap);
}

function cropBounds(region: PixelRegion, width: number, height: number) {
  const desired = Math.max(Math.max(region.width, region.height) * 6, modelSize);
  const cropWidth = Math.min(desired, width), cropHeight = Math.min(desired, height);
  const x = Math.max(0, Math.min(width - cropWidth, Math.round(region.x + region.width / 2 - cropWidth / 2)));
  const y = Math.max(0, Math.min(height - cropHeight, Math.round(region.y + region.height / 2 - cropHeight / 2)));
  return { x, y, width: cropWidth, height: cropHeight };
}

function createInputs(context: OffscreenCanvasRenderingContext2D, mask: Mask, crop: ReturnType<typeof cropBounds>, model: ModelName) {
  const source = new OffscreenCanvas(modelSize, modelSize);
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(context.canvas, crop.x, crop.y, crop.width, crop.height, 0, 0, modelSize, modelSize);
  const pixels = ctx.getImageData(0, 0, modelSize, modelSize).data;
  const area = modelSize * modelSize;
  const image = model === 'migan' ? new Uint8Array(area * 3) : new Float32Array(area * 3);
  const hole = model === 'migan' ? new Uint8Array(area).fill(255) : new Float32Array(area);
  for (let y = 0; y < modelSize; y++) for (let x = 0; x < modelSize; x++) {
    const index = y * modelSize + x;
    for (let c = 0; c < 3; c++) image[c * area + index] = model === 'migan' ? pixels[index * 4 + c] : pixels[index * 4 + c] / 255;
    const mx = Math.floor(crop.x + (x + .5) * crop.width / modelSize - mask.region.x);
    const my = Math.floor(crop.y + (y + .5) * crop.height / modelSize - mask.region.y);
    if (mx >= 0 && mx < mask.region.width && my >= 0 && my < mask.region.height && mask.pixels[my * mask.region.width + mx]) hole[index] = model === 'migan' ? 0 : 1;
  }
  return { image, hole };
}

function composite(context: OffscreenCanvasRenderingContext2D, mask: Mask, crop: ReturnType<typeof cropBounds>, rgb: ort.Tensor.DataTypeMap[ort.Tensor.Type]) {
  const canvas = new OffscreenCanvas(modelSize, modelSize);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  const image = new ImageData(modelSize, modelSize);
  const area = modelSize * modelSize;
  for (let i = 0; i < area; i++) { for (let c = 0; c < 3; c++) image.data[i * 4 + c] = Number(rgb[c * area + i]); image.data[i * 4 + 3] = 255; }
  ctx.putImageData(image, 0, 0);
  const scaled = new OffscreenCanvas(crop.width, crop.height);
  const scaledCtx = scaled.getContext('2d', { willReadFrequently: true });
  if (!scaledCtx) throw new Error('Canvas unavailable.');
  scaledCtx.drawImage(canvas, 0, 0, modelSize, modelSize, 0, 0, crop.width, crop.height);
  const predicted = scaledCtx.getImageData(0, 0, crop.width, crop.height).data;
  const { region } = mask;
  const original = context.getImageData(region.x, region.y, region.width, region.height);
  for (let y = 0; y < region.height; y++) for (let x = 0; x < region.width; x++) {
    if (!mask.pixels[y * region.width + x]) continue;
    const px = region.x + x, py = region.y + y;
    if (px < crop.x || py < crop.y || px >= crop.x + crop.width || py >= crop.y + crop.height) continue;
    const source = ((py - crop.y) * crop.width + px - crop.x) * 4, target = (y * region.width + x) * 4;
    for (let c = 0; c < 3; c++) original.data[target + c] = predicted[source + c];
  }
  context.putImageData(original, region.x, region.y);
}

export async function inpaintImage(context: OffscreenCanvasRenderingContext2D, model: ModelName, selection?: SelectionRegion) {
  const mask = await createMask(context, selection);
  if (!mask) return false;
  if (!mask.pixels.some(Boolean)) throw new Error('Watermark mask is empty.');
  const crop = cropBounds(mask.region, context.canvas.width, context.canvas.height);
  const inputs = createInputs(context, mask, crop, model);
  const session = await getSession(model);
  const image = new ort.Tensor(model === 'migan' ? 'uint8' : 'float32', inputs.image, [1, 3, modelSize, modelSize]);
  const maskTensor = new ort.Tensor(model === 'migan' ? 'uint8' : 'float32', inputs.hole, [1, 1, modelSize, modelSize]);
  const results = await session.run({ image, mask: maskTensor });
  const output = results[session.outputNames[0]];
  if (!output || output.dims[2] !== modelSize || output.dims[3] !== modelSize) throw new Error('Unexpected model output.');
  composite(context, mask, crop, await output.getData());
  return true;
}
