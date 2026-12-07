import { $ } from './dom.js';

export function initVideoSelection({ video, elements: { videoPreview, gifPreview } }) {
const selectCanvas = $('video-select-canvas'), selectContext = selectCanvas.getContext('2d');
let selectionStart, selectionDraft, selectionSnapshot;
for (const option of document.querySelectorAll('input[name=video-area]')) option.addEventListener('change', () => { $('video-select-area').hidden = option.value !== 'manual' || !option.checked; });
$('video-select-close').addEventListener('click', () => $('video-select-dialog').close());
$('video-select-area').addEventListener('click', () => {
  const source = video.isGif ? gifPreview : videoPreview;
  const width = video.isGif ? gifPreview.naturalWidth : videoPreview.videoWidth, height = video.isGif ? gifPreview.naturalHeight : videoPreview.videoHeight;
  if (!width || !height) { $('video-notice').textContent = 'Wait for the preview to load before selecting an area.'; return; }
  videoPreview.pause(); selectCanvas.width = width; selectCanvas.height = height; selectContext.drawImage(source, 0, 0, width, height);
  selectionSnapshot = selectContext.getImageData(0, 0, width, height); selectionDraft = null; $('video-select-save').disabled = true; $('video-select-hint').textContent = 'Draw a box or enter its position and size.'; $('video-select-dialog').showModal();
});
function selectionPoint(event) { const rect = selectCanvas.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) }; }
function drawSelection() {
  selectContext.putImageData(selectionSnapshot, 0, 0); if (!selectionDraft) return;
  const { x, y, width, height } = selectionDraft; selectContext.fillStyle = 'rgba(0,95,184,.25)'; selectContext.strokeStyle = '#fff'; selectContext.lineWidth = Math.max(2, selectCanvas.width / 500);
  selectContext.fillRect(x * selectCanvas.width, y * selectCanvas.height, width * selectCanvas.width, height * selectCanvas.height); selectContext.strokeRect(x * selectCanvas.width, y * selectCanvas.height, width * selectCanvas.width, height * selectCanvas.height);
}
$('area-apply').addEventListener('click', () => {
  const values = ['area-x', 'area-y', 'area-width', 'area-height'].map(id => Number($(id).value) / 100);
  const [x, y, width, height] = values;
  if (values.some(v => !Number.isFinite(v)) || x < 0 || y < 0 || width * selectCanvas.width < 4 || height * selectCanvas.height < 4 || x + width > 1 || y + height > 1) { $('video-select-hint').textContent = 'Enter a valid area within the image, at least 4 pixels wide and high.'; $('video-select-save').disabled = true; return; }
  selectionDraft = { x, y, width, height }; drawSelection(); $('video-select-save').disabled = false; $('video-select-hint').textContent = 'Area selected.';
});
selectCanvas.addEventListener('pointerdown', event => { selectionStart = selectionPoint(event); selectionDraft = null; selectCanvas.setPointerCapture(event.pointerId); });
selectCanvas.addEventListener('pointermove', event => { if (!selectionStart) return; const end = selectionPoint(event); selectionDraft = { x: Math.min(selectionStart.x, end.x), y: Math.min(selectionStart.y, end.y), width: Math.abs(end.x - selectionStart.x), height: Math.abs(end.y - selectionStart.y) }; drawSelection(); });
selectCanvas.addEventListener('pointerup', () => { selectionStart = null; const valid = selectionDraft && selectionDraft.width * selectCanvas.width >= 4 && selectionDraft.height * selectCanvas.height >= 4; $('video-select-save').disabled = !valid; $('video-select-hint').textContent = valid ? 'Area selected.' : 'Draw a box at least 4 pixels wide and high.'; });
selectCanvas.addEventListener('pointercancel', () => { selectionStart = null; selectionDraft = null; $('video-select-save').disabled = true; drawSelection(); });
$('video-select-save').addEventListener('click', () => { if (!selectionDraft) return; video.videoSelection = selectionDraft; $('video-selection-status').textContent = 'Area selected'; $('video-select-dialog').close(); });

}
