import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.cjs';
test('destination and successful conversion history persist across launches', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'gemini-desktop-'));
  try {
    const path = join(directory, 'settings.json'); const first = createStore(path); await first.load();
    const entry = { name: 'image-clean.png', type: 'image', date: '2026-01-01T00:00:00.000Z', destination: '/output' };
    await first.update({ destination: '/output', history: [entry] });
    const second = createStore(path); assert.deepEqual(await second.load(), { destination: '/output', history: [entry] });
  } finally { await rm(directory, { recursive: true, force: true }); }
});
