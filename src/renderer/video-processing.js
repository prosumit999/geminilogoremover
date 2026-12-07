import { createProcessor } from '../processor.js';
import { $ } from './dom.js';

export function initVideoProcessing({ video, elements: { videoInput }, settings, activity, images, renderSettings }) {
$('video-process').addEventListener('click', async () => {
  if (activity.videoRunning || images.isRunning() || !video.videoFile) return;
  const manual = document.querySelector('input[name=video-area]:checked').value === 'manual';
  if (manual && !video.videoSelection) { $('video-notice').textContent = 'Select the logo area before processing.'; return; }
  activity.videoRunning = true; const file = video.videoFile, selection = manual ? { ...video.videoSelection } : undefined, videoProcessors = [];
  const button = $('video-process'), started = Date.now(); let completedFrames = 0;
  button.disabled = true; button.setAttribute('aria-busy', 'true'); videoInput.disabled = true; $('video-clear').disabled = true; $('video-detect').disabled = true; $('video-region').disabled = true; $('process').disabled = true; images.render(); $('process').disabled = true;
  $('video-progress-area').hidden = false; $('video-progress').value = 0; $('video-progress-text').textContent = 'Preparing video…'; $('video-progress-count').textContent = ''; $('video-progress-time').textContent = '';
  try {
    const folder = settings.destination || await window.desktop.chooseOutputDirectory();
    if (!folder) { $('video-notice').textContent = 'Choose a destination folder to process this file.'; return; }
    settings.destination = folder; renderSettings(settings);
    const { total, width, height } = await window.desktop.startVideo(file);
    // Keep at most two full RGBA frames and two model sessions in flight.
    const concurrency = (navigator.hardwareConcurrency || 1) >= 4 && width * height * 4 <= 32 * 1024 * 1024 ? 2 : 1;
    for (let i = 0; i < concurrency; i++) videoProcessors.push(createProcessor());
    let done = false;
    while (!done) {
      const batch = [];
      for (let i = 0; i < concurrency; i++) {
        const bytes = await window.desktop.readVideoFrame();
        if (!bytes) { done = true; break; }
        batch.push({ bytes, processor: videoProcessors[i] });
      }
      if (!batch.length) break;
      $('video-progress-text').textContent = 'Processing frames';
      const results = await Promise.all(batch.map(({ bytes, processor }) => processor.process(null, false, { bytes, width, height, selection })));
      for (const result of results) {
        await window.desktop.saveVideoFrame(result.bytes, result.status === 'removed');
        completedFrames++; $('video-progress').value = total ? Math.min(99, completedFrames / total * 100) : 0;
        $('video-progress-count').textContent = total ? `${completedFrames} / ~${total}` : `${completedFrames} frames`;
        const elapsed = Math.floor((Date.now() - started) / 1000);
        const remaining = total && completedFrames < total ? ` · About ${Math.ceil(elapsed / completedFrames * (total - completedFrames))}s remaining` : '';
        $('video-progress-time').textContent = `Elapsed ${elapsed}s${remaining}`;
      }
    }
    $('video-progress-text').textContent = 'Encoding output…';
    const result = await window.desktop.finishVideo();
    $('video-progress-text').textContent = 'Finished'; $('video-progress').value = 100;
    $('video-notice').textContent = result.detected ? `Saved ${result.name} · ${manual ? 'Selected area cleaned in' : 'Logo detected in'} ${result.detected} of ${result.total} frames.${result.historySaved ? '' : ' Could not save history.'}` : `No logo detected. Saved ${result.name}; review the result.`;
    try { Object.assign(settings, await window.desktop.getSettings()); renderSettings(settings); } catch { /* Output was saved even if history cannot refresh. */ }
  } catch (error) { $('video-notice').textContent = error instanceof Error ? error.message : 'Video processing failed.'; }
  finally { await window.desktop.cleanupVideo().catch(() => {}); videoProcessors.forEach(processor => processor.dispose()); activity.videoRunning = false; button.disabled = false; button.setAttribute('aria-busy', 'false'); videoInput.disabled = false; $('video-clear').disabled = false; $('video-detect').disabled = false; $('video-region').disabled = false; images.render(); }
});

}
