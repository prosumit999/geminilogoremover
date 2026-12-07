const { readFile, writeFile, rename, mkdir } = require('node:fs/promises');
const path = require('node:path');
function createStore(file) {
  let data = { destination: null, history: [] };
  let writes = Promise.resolve();
  return {
    async load() { try { const saved = JSON.parse(await readFile(file, 'utf8')); data = { destination: typeof saved.destination === 'string' ? saved.destination : null, history: Array.isArray(saved.history) ? saved.history.filter(item => item && typeof item.name === 'string' && (item.type === 'image' || item.type === 'video') && typeof item.destination === 'string' && typeof item.date === 'string' && Number.isFinite(Date.parse(item.date))).slice(0, 1000) : [] }; } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; } return data; },
    get() { return data; },
    async update(change) { data = { ...data, ...change }; const snapshot = JSON.stringify(data, null, 2); writes = writes.catch(() => {}).then(async () => { await mkdir(path.dirname(file), { recursive: true }); const temporary = `${file}.tmp`; await writeFile(temporary, snapshot); await rename(temporary, file); }); await writes; return data; },
  };
}
module.exports = { createStore };
