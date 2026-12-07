import player from './vendor/engine.js';
const map48Url = './engine/assets/bg_48.png';
const map96Url = './engine/assets/bg_96.png';
const map96NewUrl = './engine/assets/bg_96_20260520.png';
const map36Url = './engine/assets/bg_36_v2.bin';

async function loadImageData(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Unable to load watermark template.');
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable.');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally { bitmap.close(); }
}

let initialized: Promise<void> | undefined;

async function loadTemplates() {
  const [map48, map96, map96NewMargin, map36Response] = await Promise.all([
    loadImageData(map48Url), loadImageData(map96Url), loadImageData(map96NewUrl), fetch(map36Url),
  ]);
  if (!map36Response.ok) throw new Error('Unable to load watermark template.');
  const bytes = await map36Response.arrayBuffer();
  if (bytes.byteLength !== 36 * 36 * Float32Array.BYTES_PER_ELEMENT) throw new Error('Invalid watermark template.');
  player.initializeWorker({ map48, map96, map96NewMargin, map36V2: new Float32Array(bytes) });
}

function initializePlayer() {
  initialized ??= loadTemplates().catch((error) => { initialized = undefined; throw error; });
  return initialized;
}

export async function removeWithPlayer(imageData: ImageData) {
  await initializePlayer();
  return player.processWorker(imageData);
}

export async function detectWithPlayer(imageData: ImageData) {
  await initializePlayer();
  return player.detectWorker(imageData);
}
