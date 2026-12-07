import { $ } from './dom.js';
import { initVideoDetection } from './video-detection.js';
import { initVideoSelection } from './video-selection.js';
import { initVideoProcessing } from './video-processing.js';

export function initVideo({ settings, activity, images, renderSettings }) {
  const video = { videoUrl: undefined, isGif: false, videoFile: undefined, videoSelection: null };
const videoInput = $('video-file'), videoPreview = $('video-preview'), gifPreview = $('gif-preview'), videoDropzone = $('video-dropzone');

function clearVideo() {
  videoPreview.pause(); videoPreview.removeAttribute('src'); videoPreview.load(); gifPreview.removeAttribute('src'); gifPreview.hidden = true; videoPreview.hidden = false;
  if (video.videoUrl) URL.revokeObjectURL(video.videoUrl);
  video.videoUrl = undefined; video.videoFile = undefined; video.videoSelection = null; $('video-selection-status').textContent = ''; $('video-region').querySelector('input[value=auto]').checked = true; $('video-select-area').hidden = true; $('video-progress-area').hidden = true; $('video-detection').textContent = ''; videoInput.value = ''; $('video-preview-section').hidden = true;
}
function selectVideo(file) {
  if (activity.videoRunning) return;
  if (!file) return;
  if (!/\.(mp4|webm|mov|gif)$/i.test(file.name) && !['video/mp4', 'video/webm', 'video/quicktime', 'image/gif'].includes(file.type)) {
    $('video-notice').textContent = 'Choose an MP4, WebM, MOV or GIF file.'; return;
  }
  clearVideo(); video.videoFile = file; video.isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name); video.videoUrl = URL.createObjectURL(file); videoPreview.hidden = video.isGif; gifPreview.hidden = !video.isGif; if (video.isGif) gifPreview.src = video.videoUrl; else videoPreview.src = video.videoUrl; $('video-detect').textContent = video.isGif ? 'Detect logo in first frame' : 'Detect logo in current frame';
  $('video-name').textContent = file.name; $('video-info').textContent = `${(file.size / 1024 / 1024).toFixed(1)} MB`;
  $('video-preview-section').hidden = false; $('video-notice').textContent = 'Processing happens offline. Output uses a constant frame rate; videos are saved as MP4.';
}
videoInput.addEventListener('change', () => selectVideo(videoInput.files[0]));
$('video-clear').addEventListener('click', clearVideo);
for (const type of ['dragenter', 'dragover']) videoDropzone.addEventListener(type, event => { event.preventDefault(); videoDropzone.classList.add('dragging'); });
for (const type of ['dragleave', 'drop']) videoDropzone.addEventListener(type, event => { event.preventDefault(); videoDropzone.classList.remove('dragging'); });
videoDropzone.addEventListener('drop', event => selectVideo(event.dataTransfer.files[0]));
videoPreview.addEventListener('error', () => { if (video.videoUrl) $('video-notice').textContent = 'This video cannot be previewed on this system. Try another format.'; });
gifPreview.addEventListener('error', () => { if (video.videoUrl && video.isGif) $('video-notice').textContent = 'This GIF cannot be previewed. Try another file.'; });
window.addEventListener('beforeunload', clearVideo);


  const elements = { videoInput, videoPreview, gifPreview };
  initVideoDetection({ video, elements });
  initVideoSelection({ video, elements });
  initVideoProcessing({ video, elements, settings, activity, images, renderSettings });
}
