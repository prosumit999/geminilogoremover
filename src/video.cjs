const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { safeFilename } = require('./output.cjs');

function executable(name) {
  const file = path.join(__dirname, '../bin', `${name}${process.platform === 'win32' ? '.exe' : ''}`);
  return file.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
}
function run(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true }); let stdout = '', stderr = '';
    child.stdout.on('data', data => { stdout += data; if (stdout.length > 10_000_000) child.kill(); });
    child.stderr.on('data', data => { stderr = (stderr + data).slice(-4000); });
    child.on('error', reject); child.on('close', code => code === 0 ? resolve(stdout) : reject(new Error(`Video tool failed: ${stderr.slice(-800)}`)));
  });
}
function processHandle(args, mode) {
  const child = spawn(executable('ffmpeg'), args, { windowsHide: true, stdio: [mode === 'encode' ? 'pipe' : 'ignore', mode === 'decode' ? 'pipe' : 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', data => { stderr = (stderr + data).slice(-4000); });
  const done = new Promise((resolve, reject) => { child.on('error', reject); child.on('close', code => code === 0 ? resolve() : reject(new Error(`Video ${mode} failed: ${stderr.slice(-800)}`))); });
  done.catch(() => {});
  if (child.stdin) child.stdin.on('error', () => {});
  return { child, done };
}
function createVideoJobs({ getDestination, addHistory }) {
  let job;
  async function cleanup() {
    if (!job) return;
    const active = job; job = undefined;
    for (const proc of [active.decoder, active.encoder]) { if (proc && proc.child.exitCode === null) proc.child.kill(); }
    await Promise.allSettled([active.decoder?.done, active.encoder?.done].filter(Boolean));
    await fs.rm(active.dir, { recursive: true, force: true });
  }
  return {
    async start(source) {
      if (job) throw new Error('A video is already being processed.');
      if (typeof source !== 'string' || !/\.(mp4|mov|webm|gif)$/i.test(source)) throw new Error('Choose an MP4, MOV, WebM, or GIF file.');
      if (!getDestination()) throw new Error('Choose a destination folder first.');
      const info = await fs.stat(source); if (!info.isFile() || !info.size) throw new Error('Video file is empty or unavailable.');
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gemini-video-')); job = { dir, source, destination: getDestination(), gif: /\.gif$/i.test(source), read: 0, current: 0, detected: 0, chunks: [], chunkBytes: 0, eof: false };
      try {
        const metadata = JSON.parse(await run(executable('ffprobe'), ['-v', 'error', '-select_streams', 'v:0', '-show_streams', '-show_format', '-of', 'json', source]));
        const stream = metadata.streams?.[0]; if (!stream || !stream.width || !stream.height || stream.width > 8192 || stream.height > 8192) throw new Error('Unsupported video or dimensions exceed 8192 pixels.');
        const fps = stream.avg_frame_rate && stream.avg_frame_rate !== '0/0' ? stream.avg_frame_rate : stream.r_frame_rate;
        if (!/^\d+\/\d+$/.test(fps) || Number(fps.split('/')[1]) === 0 || Number(fps.split('/')[0]) === 0) throw new Error('Could not determine the video frame rate.');
        const rotation = Number(stream.side_data_list?.find(side => Number.isFinite(side.rotation))?.rotation ?? stream.tags?.rotate ?? 0);
        const swap = Math.abs(rotation) % 180 === 90;
        const width = swap ? stream.height : stream.width, height = swap ? stream.width : stream.height;
        Object.assign(job, { fps, width, height, frameSize: width * height * 4 });
        const duration = Number(stream.duration || metadata.format?.duration), rate = Number(fps.split('/')[0]) / Number(fps.split('/')[1]);
        const total = Number(stream.nb_frames) || (Number.isFinite(duration) ? Math.round(duration * rate) : 0); job.estimatedTotal = total;
        const ext = job.gif ? '.gif' : '.mp4'; job.tempOutput = path.join(dir, `output${ext}`);
        job.decoder = processHandle(['-hide_banner', '-loglevel', 'error', '-i', source, '-map', '0:v:0', '-vsync', '0', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], 'decode');
        job.iterator = job.decoder.child.stdout[Symbol.asyncIterator]();
        const input = ['-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${job.width}x${job.height}`, '-framerate', fps, '-i', 'pipe:0'];
        const output = job.gif ? ['-loop', '0', job.tempOutput] : ['-i', source, '-map', '0:v:0', '-map', '1:a:0?', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', job.tempOutput];
        job.encoder = processHandle([...input, ...output], 'encode');
        return { total, width: job.width, height: job.height };
      } catch (error) { await cleanup(); throw error; }
    },
    async frame() {
      const active = job; if (!active) throw new Error('No video is being processed.');
      if (active.reading) throw new Error('Another frame read is in progress.'); active.reading = true;
      try {
        while (active.chunkBytes < active.frameSize && !active.eof) {
          const chunk = await active.iterator.next();
          if (chunk.done) { active.eof = true; await active.decoder.done; break; }
          active.chunks.push(chunk.value); active.chunkBytes += chunk.value.length;
        }
        if (!active.chunkBytes && active.eof) { if (!active.read) throw new Error('The video contains no decodable frames.'); return null; }
        if (active.chunkBytes < active.frameSize) throw new Error('Video ended with an incomplete frame.');
        const frame = Buffer.allocUnsafe(active.frameSize); let offset = 0;
        while (offset < frame.length) {
          const chunk = active.chunks[0], count = Math.min(chunk.length, frame.length - offset);
          chunk.copy(frame, offset, 0, count); offset += count; active.chunkBytes -= count;
          if (count === chunk.length) active.chunks.shift(); else active.chunks[0] = chunk.subarray(count);
        }
        active.read++; return frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength);
      } finally { active.reading = false; }
    },
    async put(bytes, removed) {
      const active = job;
      if (!active || active.current >= active.read || !(bytes instanceof ArrayBuffer) || bytes.byteLength !== active.frameSize || typeof removed !== 'boolean') throw new Error('Invalid video frame.');
      const writable = active.encoder.child.stdin;
      if (writable.destroyed) { await active.encoder.done; throw new Error('Video encoder stopped.'); }
      await new Promise((resolve, reject) => writable.write(Buffer.from(bytes), error => error ? reject(error) : resolve()));
      if (removed) active.detected++; active.current++;
      return { current: active.current };
    },
    async finish() {
      if (!job || !job.eof || !job.current || job.current !== job.read) throw new Error('Video processing has not finished.');
      const active = job, ext = active.gif ? '.gif' : '.mp4';
      active.encoder.child.stdin.end(); await active.encoder.done;
      const stem = path.parse(safeFilename(path.basename(active.source))).name; let saved;
      for (let i = 0; i < 10000; i++) {
        const candidate = safeFilename(`${stem}-${active.detected ? 'clean' : 'original'}${i ? ` (${i + 1})` : ''}${ext}`);
        try { await fs.copyFile(active.tempOutput, path.join(active.destination, candidate), require('node:fs').constants.COPYFILE_EXCL); saved = candidate; break; }
        catch (error) { if (error.code !== 'EEXIST') throw error; }
      }
      if (!saved) throw new Error('Could not find an available output filename.');
      let historySaved = true;
      if (active.detected) try { await addHistory({ name: saved, type: 'video', date: new Date().toISOString(), destination: active.destination }); } catch { historySaved = false; }
      const result = { name: saved, detected: active.detected, total: active.current, historySaved }; await cleanup(); return result;
    }, cleanup,
  };
}
module.exports = { createVideoJobs };
