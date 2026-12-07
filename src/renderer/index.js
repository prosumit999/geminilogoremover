import { $ } from './dom.js';
import { initImages } from './images.js';
import { initVideo } from './video.js';
import { initNavigationAndSettings, renderSettings } from './settings.js';

const settings = { destination: null, history: [] };
const activity = { videoRunning: false };
const images = initImages({ settings, activity, renderSettings });
initVideo({ settings, activity, images, renderSettings });
initNavigationAndSettings({ settings, images });
images.render();
window.desktop.getSettings().then(value => {
  Object.assign(settings, value);
  renderSettings(settings);
  images.render();
}).catch(() => { $('notice').textContent = 'Could not load settings.'; });
