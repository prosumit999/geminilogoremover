import { $ } from './dom.js';

export function initImagePreview() {
  let previewUrls = [];
function closePreview() { for (const url of previewUrls) URL.revokeObjectURL(url); previewUrls = []; }
$('close-preview').addEventListener('click', () => $('preview-dialog').close());
$('preview-dialog').addEventListener('close', closePreview);
$('compare-slider').addEventListener('input', event => { const value = Number(event.target.value); $('preview-before-layer').style.clipPath = `inset(0 ${100 - value}% 0 0)`; $('compare-divider').style.left = `${value}%`; event.target.setAttribute('aria-valuetext', `${value}% original`); });
async function showPreview(item) {
  try {
    const bytes = await window.desktop.readImage(item.token);
    closePreview();
    previewUrls = [URL.createObjectURL(item.file), URL.createObjectURL(new Blob([bytes], { type: item.resultType }))];
    $('preview-before').src = previewUrls[0]; $('preview-after').src = previewUrls[1];
    $('preview-title').textContent = item.file.name;
    $('compare-slider').value = 50; $('preview-before-layer').style.clipPath = 'inset(0 50% 0 0)'; $('compare-divider').style.left = '50%'; $('compare-slider').setAttribute('aria-valuetext', '50% original');
    $('preview-dialog').showModal();
  } catch { $('notice').textContent = `Could not open the saved result for ${item.file.name}. It may have been moved or deleted.`; }
}

  return { closePreview, showPreview };
}
