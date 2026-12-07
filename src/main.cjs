const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const savedFiles = new Map();
const { writeUnique } = require('./output.cjs');
const { createVideoJobs } = require('./video.cjs');
const { createStore } = require('./store.cjs');

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;
let windowRef;
let store;
const videoJobs = createVideoJobs({ getDestination: () => store.get().destination, addHistory: record => store.update({ history: [record, ...store.get().history].slice(0, 1000) }) });

function trusted(event) {
  return windowRef && event.sender === windowRef.webContents && event.senderFrame === windowRef.webContents.mainFrame;
}

ipcMain.handle('settings:get', (event) => {
  if (!trusted(event)) throw new Error('Invalid request.');
  return store.get();
});
ipcMain.handle('output:choose', async (event) => {
  if (!trusted(event)) throw new Error('Invalid request.');
  const result = await dialog.showOpenDialog(windowRef, { title: 'Choose a destination folder', defaultPath: store.get().destination || undefined, properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || !result.filePaths[0]) return null;
  await store.update({ destination: result.filePaths[0] });
  return result.filePaths[0];
});

ipcMain.handle('output:save', async (event, name, bytes, converted) => {
  const destination = store.get().destination;
  if (!trusted(event) || !destination) throw new Error('Choose an output folder first.');
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength === 0 || bytes.byteLength > MAX_OUTPUT_BYTES || typeof converted !== 'boolean') throw new Error('Invalid image data.');
  const saved = await writeUnique(destination, name, Buffer.from(bytes));
  const token = randomUUID();
  savedFiles.set(token, path.join(destination, saved));
  if (converted) {
    const record = { name: saved, type: 'image', date: new Date().toISOString(), destination };
    try { await store.update({ history: [record, ...store.get().history].slice(0, 1000) }); }
    catch (error) { console.error('Could not save conversion history:', error); return { name: saved, token, historySaved: false }; }
  }
  return { name: saved, token, historySaved: true };
});

ipcMain.handle('output:read', async (event, token) => {
  if (!trusted(event) || typeof token !== 'string' || !savedFiles.has(token)) throw new Error('Image is unavailable.');
  const file = await fs.open(savedFiles.get(token), 'r');
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_OUTPUT_BYTES) throw new Error('Invalid saved image.');
    const bytes = await file.readFile();
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  } finally { await file.close(); }
});
ipcMain.handle('output:open', async event => {
  if (!trusted(event)) throw new Error('Invalid request.');
  const destination = store.get().destination;
  if (!destination) throw new Error('Choose a destination folder first.');
  const error = await shell.openPath(destination);
  if (error) throw new Error(error);
});
ipcMain.handle('output:empty', async event => {
  if (!trusted(event)) throw new Error('Invalid request.');
  const destination = store.get().destination;
  if (!destination) throw new Error('Choose a destination folder first.');
  const info = await fs.lstat(destination);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Choose a regular folder to empty.');
  const resolved = await fs.realpath(destination);
  if (resolved === path.parse(resolved).root || resolved === await fs.realpath(app.getPath('home'))) throw new Error('For safety, a drive root or your home folder cannot be emptied.');
  const answer = await dialog.showMessageBox(windowRef, { type: 'warning', title: 'Empty destination folder?', message: 'Permanently delete all contents of this folder?', detail: `${resolved}\n\nAll files and subfolders will be permanently deleted, including files not created by this app. This cannot be undone.`, buttons: ['Cancel', 'Delete all contents'], defaultId: 0, cancelId: 0, noLink: true });
  if (answer.response !== 1) return false;
  if (store.get().destination !== destination || await fs.realpath(destination) !== resolved) throw new Error('Destination changed. Please try again.');
  for (const entry of await fs.readdir(resolved)) await fs.rm(path.join(resolved, entry), { recursive: true, force: true });
  for (const [token, filename] of savedFiles) if (path.dirname(filename) === destination) savedFiles.delete(token);
  return true;
});

for (const [channel, action] of Object.entries({ 'video:start': 'start', 'video:frame': 'frame', 'video:put': 'put', 'video:finish': 'finish', 'video:cleanup': 'cleanup' })) {
  ipcMain.handle(channel, (event, ...args) => { if (!trusted(event)) throw new Error('Invalid request.'); return videoJobs[action](...args); });
}

function createWindow() {
  windowRef = new BrowserWindow({
    width: 1120, height: 850, minWidth: 620, minHeight: 620, show: false, title: 'Gemini Logo Remover',
    icon: path.join(__dirname, '../public/logo.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  windowRef.setMenuBarVisibility(false);
  windowRef.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  windowRef.webContents.on('will-attach-webview', event => event.preventDefault());
  windowRef.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  windowRef.webContents.on('will-navigate', (event) => event.preventDefault());
  windowRef.on('closed', () => { windowRef = undefined; videoJobs.cleanup().catch(console.error); });
  const splash = new BrowserWindow({ width: 420, height: 260, frame: false, resizable: false, alwaysOnTop: true, show: false, backgroundColor: '#f3f3f3', icon: path.join(__dirname, '../public/logo.png'), webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  splash.loadFile(path.join(__dirname, '../dist/splash.html'));
  splash.once('ready-to-show', () => splash.show());
  const mainWindow = windowRef;
  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  Promise.all([new Promise(resolve => mainWindow.once('ready-to-show', resolve)), new Promise(resolve => setTimeout(resolve, 900))]).then(() => { if (!mainWindow.isDestroyed()) mainWindow.show(); if (!splash.isDestroyed()) splash.close(); });
  mainWindow.once('closed', () => { if (!splash.isDestroyed()) splash.close(); });
}

app.whenReady().then(async () => { store = createStore(path.join(app.getPath('userData'), 'settings.json')); await store.load(); createWindow(); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); }).catch(error => { dialog.showErrorBox('Could not start Gemini Logo Remover', `The app could not load its settings. ${error.message}`); app.quit(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
