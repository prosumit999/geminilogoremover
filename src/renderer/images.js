import { createProcessor } from '../processor.js';
import { validateFile, outputName } from '../validation.js';
import { $ } from './dom.js';
import { initImagePreview } from './image-preview.js';

export function initImages({ settings, activity, renderSettings }) {
  const input = $('files'), queue = $('queue'), items = [], processor = createProcessor();
  let running = false, completed = 0, total = 0, startedAt = 0, timer;
  const { closePreview, showPreview } = initImagePreview();
function updateTime() {
  if (!total || !startedAt) return;
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const format = value => value >= 60 ? `${Math.floor(value / 60)}m ${value % 60}s` : `${value}s`;
  const remaining = completed ? Math.max(0, Math.ceil(seconds / completed * (total - completed))) : 0;
  $('progress-time').textContent = running ? `Elapsed ${format(seconds)} · ${completed ? `About ${format(remaining)} remaining` : 'Estimating remaining time after the first image'}` : `Completed in ${format(seconds)}`;
}
function render() {
  $('choose-folder').disabled = running || activity.videoRunning; $('open-folder').disabled = !settings.destination; $('empty-folder').disabled = running || activity.videoRunning || !settings.destination;
  $('count').textContent = `(${items.length})`; $('empty').hidden = items.length > 0; $('clear').disabled = running || !items.length;
  $('process').disabled = running || activity.videoRunning || !items.some(item => item.status === 'ready' || item.status === 'error');
  $('process').setAttribute('aria-busy', String(running));
  $('process-label').textContent = running ? 'Processing images…' : items.some(item => item.status === 'error') ? 'Remove watermarks / retry failed' : 'Remove watermarks →';
  input.disabled = running; queue.replaceChildren();
  for (const item of items) {
    const li = document.createElement('li'), icon = document.createElement('span'), details = document.createElement('div'), name = document.createElement('span'), status = document.createElement('span'), remove = document.createElement('button');
    icon.className = 'file-icon'; icon.textContent = '▧'; icon.setAttribute('aria-hidden', 'true'); details.className = 'file-details'; name.className = 'file-name'; name.textContent = item.file.name; name.title = item.file.name;
    status.className = `file-status${item.status === 'error' ? ' error' : ''}`; status.textContent = item.detail;
    const preview = document.createElement('button'); preview.type = 'button'; preview.className = 'preview-button'; preview.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'; preview.disabled = !item.token; preview.title = item.token ? 'Preview before and after' : 'Preview available after processing'; preview.setAttribute('aria-label', `Preview ${item.file.name} before and after`); preview.addEventListener('click', () => showPreview(item));
    const retry = document.createElement('button'); retry.type = 'button'; retry.className = 'preview-button reprocess-button'; retry.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 12-2L20 12M4 12l2.4 5a7 7 0 0 0 12-2"/></svg>'; retry.disabled = running || (!item.token && item.status !== 'error'); retry.title = 'Reprocess this image'; retry.setAttribute('aria-label', `Reprocess ${item.file.name}`); retry.addEventListener('click', () => processImages([item]));
    remove.type = 'button'; remove.className = 'remove'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remove ${item.file.name}`); remove.disabled = running;
    remove.addEventListener('click', () => { items.splice(items.indexOf(item), 1); render(); }); details.append(name, status); li.append(icon, details, preview, retry, remove); queue.append(li);
  }
  $('progress-area').hidden = total === 0; $('progress').value = total ? completed / total * 100 : 0; $('progress-count').textContent = `${completed} / ${total}`; $('progress-text').textContent = running ? 'Processing images' : 'Batch finished';
}
function addFiles(files) {
  if (running) return; let rejected = 0;
  for (const file of files) { if (validateFile(file)) { rejected++; continue; } items.push({ file, status: 'ready', detail: 'Ready to process' }); }
  $('notice').textContent = rejected ? `${rejected} file(s) could not be added. Choose PNG, JPEG or WebP images up to 20 MB each.` : ''; total = 0; completed = 0; startedAt = 0; render();
}
input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
const dropzone = $('dropzone');
for (const type of ['dragenter', 'dragover']) dropzone.addEventListener(type, event => { event.preventDefault(); if (!running) dropzone.classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) dropzone.addEventListener(type, event => { event.preventDefault(); dropzone.classList.remove('dragging'); });
dropzone.addEventListener('drop', event => addFiles(event.dataTransfer.files));
$('clear').addEventListener('click', () => { items.length = 0; total = 0; completed = 0; $('notice').textContent = ''; render(); });
$('process').addEventListener('click', () => processImages(items.filter(item => item.status === 'ready' || item.status === 'error')));
async function processImages(pending) {
  if (running) return; running = true; render();
  try {
    const folder = settings.destination || await window.desktop.chooseOutputDirectory();
    if (!folder) { $('notice').textContent = 'No folder selected. Your images are ready when you are.'; return; }
    settings.destination = folder; renderSettings(settings);
    let historyFailed = false;
    total = pending.length; completed = 0; startedAt = Date.now(); clearInterval(timer); timer = setInterval(updateTime, 1000); updateTime(); $('notice').textContent = `Saving results to ${folder}`; render();
    for (const item of pending) {
      item.status = 'processing'; item.detail = 'Processing…'; render();
      try {
        const result = await processor.process(item.file);
        const savedResult = await window.desktop.saveImage(outputName(item.file.name, result.blob.type, result.status), await result.blob.arrayBuffer(), result.status === 'removed');
        const saved = savedResult.name; item.token = savedResult.token; item.resultType = result.blob.type;
        if (!savedResult.historySaved) historyFailed = true;
        item.status = result.status; item.detail = result.status === 'removed' ? `Saved as ${saved}` : `Original saved as ${saved} · ${result.status === 'not-detected' ? 'No watermark detected' : 'Watermark could not be removed'}`;
      } catch (error) { item.status = 'error'; item.detail = error instanceof Error ? error.message : 'Processing failed.'; }
      completed++; updateTime(); render();
    }
    const failed = pending.filter(item => item.status === 'error').length;
    $('notice').textContent = failed ? `Finished with ${failed} failed image(s). You can retry them.` : `Finished processing ${pending.length} image(s). Results saved to ${folder}.`;
    if (historyFailed) $('notice').textContent += ' Some history entries could not be saved.';
    try { Object.assign(settings, await window.desktop.getSettings()); renderSettings(settings); } catch { $('notice').textContent += ' Could not refresh history.'; }
  } catch (error) { $('notice').textContent = error instanceof Error ? error.message : 'Unable to choose an output folder.'; }
  finally { running = false; clearInterval(timer); updateTime(); render(); }
}
window.addEventListener('beforeunload', () => { clearInterval(timer); closePreview(); processor.dispose(); });


  return { render, items, isRunning: () => running };
}
