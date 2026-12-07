import { createProcessor } from '../processor.js';
import { $ } from './dom.js';

export function initVideoDetection({ video, elements: { videoPreview, gifPreview } }) {
$('video-detect').addEventListener('click', async () => {
  const source = video.isGif ? gifPreview : videoPreview;
  const width = video.isGif ? gifPreview.naturalWidth : videoPreview.videoWidth, height = video.isGif ? gifPreview.naturalHeight : videoPreview.videoHeight;
  if (!video.videoUrl || !width || !height) return;
  const button = $('video-detect'); button.disabled = true;
  $('video-detection').textContent = 'Checking the current frame…';
  try {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d'); if (!context) throw new Error('Cannot read this frame.');
    context.drawImage(source, 0, 0);
    const frame = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!frame) throw new Error('Cannot read this frame.');
    const frameProcessor = createProcessor();
    try {
      const result = await frameProcessor.process(frame, true);
      $('video-detection').textContent = result.detected ? 'A Gemini-style sparkle was detected in this frame. Detection can vary between frames.' : 'No Gemini-style sparkle was detected in this frame. Try another file or video frame.';
    } finally { frameProcessor.dispose(); }
  } catch (error) { $('video-detection').textContent = error instanceof Error ? error.message : 'Could not check this frame.'; }
  finally { button.disabled = false; }
});



}
