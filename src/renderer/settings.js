import { $ } from './dom.js';

export function renderSettings(settings) {
  $('destination').textContent = settings.destination || 'No folder selected';
  const history = $('history'); history.replaceChildren();
  $('history-empty').hidden = settings.history.length > 0;
  for (const entry of settings.history) {
    const li = document.createElement('li'), icon = document.createElement('span'), details = document.createElement('div'), name = document.createElement('span'), status = document.createElement('span');
    icon.className = 'file-icon'; icon.textContent = entry.type === 'video' ? '▻' : '▧'; details.className = 'file-details'; name.className = 'file-name'; name.textContent = entry.name; status.className = 'file-status';
    status.textContent = `${entry.type === 'video' ? 'Video' : 'Image'} · ${new Date(entry.date).toLocaleString()} · ${entry.destination}`;
    details.append(name, status); li.append(icon, details); history.append(li);
  }
}
export function initNavigationAndSettings({ settings, images }) {
for (const button of document.querySelectorAll('.nav-item')) button.addEventListener('click', () => {
  for (const item of document.querySelectorAll('.nav-item')) { const active = item === button; item.classList.toggle('active', active); if (active) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current'); }
  for (const page of document.querySelectorAll('.page')) page.hidden = page.id !== `page-${button.dataset.page}`;
});
$('choose-folder').addEventListener('click', async () => { try { const folder = await window.desktop.chooseOutputDirectory(); if (folder) { settings.destination = folder; renderSettings(settings); images.render(); } } catch { $('destination').textContent = 'Could not save destination. Please try again.'; } });
$('open-folder').addEventListener('click', async () => { try { await window.desktop.openOutputDirectory(); } catch (error) { $('destination').textContent = error.message; } });
$('empty-folder').addEventListener('click', async () => { try { if (await window.desktop.emptyOutputDirectory()) { for (const item of images.items) item.token = null; images.render(); $('destination').textContent = `${settings.destination} · Folder emptied`; } } catch (error) { $('destination').textContent = error.message; } });
}
