import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { verifyMedia } from './verify-studio-media';

const space = mkdtempSync(join(tmpdir(), 'studio-verifier-'));
const expected = { durationMs: 1000, width: 96, height: 64, hasAudio: true };
const inspect = (file: string, overrides = {}) =>
  verifyMedia({ path: join(space, file), expected: { ...expected, ...overrides }, fps: 25 });
before(() => {
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=96x64:r=25:d=1',
    '-f',
    'lavfi',
    '-i',
    'sine=duration=1',
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    join(space, 'full.mp4'),
  ]);
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    join(space, 'full.mp4'),
    '-an',
    '-c:v',
    'copy',
    join(space, 'silent.mp4'),
  ]);
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    join(space, 'full.mp4'),
    '-c',
    'copy',
    join(space, 'quicktime.mov'),
  ]);
  const bytes = readFileSync(join(space, 'full.mp4'));
  writeFileSync(join(space, 'partial.mp4'), bytes.subarray(0, Math.floor(bytes.length * 0.82)));
});
after(() => rmSync(space, { recursive: true, force: true }));
test('decodes both streams and applies the one-frame duration tolerance', async () => {
  assert.equal((await inspect('full.mp4', { durationMs: 1040 })).ok, true);
  assert.equal((await inspect('full.mp4', { durationMs: 1050 })).ok, false);
});
test('detects missing audio and unexpected dimensions', async () => {
  assert.ok((await inspect('silent.mp4')).diagnostics.some((d) => d.code === 'audio'));
  assert.ok(
    (await inspect('full.mp4', { width: 64 })).diagnostics.some((d) => d.code === 'dimensions')
  );
});
test('rejects truncated payload despite an intact faststart index', async () => {
  assert.equal((await inspect('partial.mp4')).ok, false);
});
test('distinguishes a QuickTime container that shares the MP4 demuxer', async () => {
  assert.ok((await inspect('quicktime.mov')).diagnostics.some((d) => d.code === 'container'));
});
