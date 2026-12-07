const path = require('node:path');
const { writeFile } = require('node:fs/promises');

function safeFilename(name) {
  if (typeof name !== 'string') throw new Error('Invalid output filename.');
  let safe = name.replace(/[\\/\x00-\x1f\x7f<>:"|?*]/g, '_').replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (!safe) throw new Error('Invalid output filename.');
  const extension = path.extname(safe).slice(0, 12);
  let stem = safe.slice(0, safe.length - path.extname(safe).length);
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) stem = `_${stem}`;
  // Limit UTF-8 bytes, not JavaScript characters, to stay under common filesystem limits.
  while (Buffer.byteLength(stem + extension, 'utf8') > 180) stem = Array.from(stem).slice(0, -1).join('');
  safe = `${stem || 'image'}${extension}`;
  return safe;
}
async function writeUnique(directory, name, data) {
  const filename = safeFilename(name), extension = path.extname(filename), stem = filename.slice(0, filename.length - extension.length);
  for (let index = 0; index < 10000; index++) {
    const candidate = index === 0 ? filename : `${stem} (${index + 1})${extension}`;
    try { await writeFile(path.join(directory, candidate), data, { flag: 'wx' }); return candidate; }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  throw new Error('Could not find an available filename.');
}
module.exports = { safeFilename, writeUnique };
