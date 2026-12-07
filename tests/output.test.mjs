import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { safeFilename, writeUnique } from '../src/output.cjs';

test('sanitizes unsafe and platform-reserved names while preserving extensions', () => {
  assert.equal(safeFilename('../a.png'), '_a.png');
  assert.equal(safeFilename('CON.png'), '_CON.png');
  const long = safeFilename(`${'ह'.repeat(150)}.png`);
  assert.ok(Buffer.byteLength(long) <= 180); assert.ok(long.endsWith('.png'));
  assert.throws(() => safeFilename('...'));
});
test('saves distinct files without overwriting an existing image', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'gemini-output-'));
  try {
    assert.equal(await writeUnique(directory, 'image.png', 'first'), 'image.png');
    assert.equal(await writeUnique(directory, 'image.png', 'second'), 'image (2).png');
    assert.equal(await readFile(join(directory, 'image.png'), 'utf8'), 'first');
    assert.equal(await readFile(join(directory, 'image (2).png'), 'utf8'), 'second');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
