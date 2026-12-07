import { detectWithPlayer } from './engine/player';
import { inpaintImage } from './engine/inpaint';

self.onmessage = async ({ data: { file, detectOnly, raw } }) => {
  try {
    const bitmap = raw ? null : await createImageBitmap(file);
    const width = raw ? raw.width : bitmap.width, height = raw ? raw.height : bitmap.height;
    try {
      if (width > 8192 || height > 8192) throw new Error('Image exceeds 8192 pixels on one side.');
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Image processing is unavailable.');
      if (raw) {
        if (!(raw.bytes instanceof ArrayBuffer) || raw.bytes.byteLength !== width * height * 4) throw new Error('Invalid video frame.');
        context.putImageData(new ImageData(new Uint8ClampedArray(raw.bytes), width, height), 0, 0);
      } else context.drawImage(bitmap, 0, 0);
      if (detectOnly) {
        const found = await detectWithPlayer(context.getImageData(0, 0, width, height));
        self.postMessage({ ok: true, detected: found.detected });
        return;
      }
      let applied;
      try { applied = await inpaintImage(context, 'migan', raw?.selection); }
      catch (error) { throw new Error(`Image processing failed. The bundled AI model may be missing or damaged. Reinstall the app and try again. ${error.message || ''}`); }
      if (raw) { const pixels = applied ? context.getImageData(0, 0, width, height).data.buffer : raw.bytes; self.postMessage({ ok: true, status: applied ? 'removed' : 'not-detected', bytes: pixels }, [pixels]); return; }
      if (!applied) { self.postMessage({ ok: true, status: 'not-detected', blob: file }); return; }
      const blob = await canvas.convertToBlob({ type: file.type, quality: 0.95 });
      self.postMessage({ ok: true, status: 'removed', blob });
    } finally { bitmap?.close(); }
  } catch (error) { self.postMessage({ ok: false, error: error instanceof Error ? error.message : 'Image processing failed.' }); }
};
