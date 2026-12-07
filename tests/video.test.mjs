import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const { createVideoJobs } = createRequire(import.meta.url)('../src/video.cjs');
const exec = promisify(execFile);

test('streams frames in order and preserves audio without temporary frame files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gemini-stream-test-'));
  const ffmpeg = join(process.cwd(), 'bin', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  const ffprobe = join(process.cwd(), 'bin', process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
  const source = join(dir, 'source.mp4');
  const jobs = createVideoJobs({ getDestination: () => dir, addHistory: async () => {} });
  try {
    await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=32x32:rate=2:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', source]);
    const { width, height } = await jobs.start(source);
    assert.equal(width, 32); assert.equal(height, 32);
    const first = await jobs.frame(), second = await jobs.frame();
    assert.equal(first.byteLength, width * height * 4); assert.equal(second.byteLength, first.byteLength);
    assert.equal(await jobs.frame(), null);
    await jobs.put(first, false); await jobs.put(second, false);
    const result = await jobs.finish(); assert.equal(result.total, 2); assert.equal(result.detected, 0);
    const probe = await exec(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'json', join(dir, result.name)]);
    assert.deepEqual(JSON.parse(probe.stdout).streams.map(s => s.codec_type).sort(), ['audio', 'video']);
  } finally { await jobs.cleanup(); await rm(dir, { recursive: true, force: true }); }
});
