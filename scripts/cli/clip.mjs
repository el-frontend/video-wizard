import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  mkdir,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { readSession, saveSession } from './session.mjs';
import {
  digest,
  studioClient,
  studioDetail,
  StudioHttpError,
  videoTypes,
} from './studio-client.mjs';

const usage = [
  'Usage: pnpm clip login [--config defaults.json]',
  '       pnpm clip clip --input PATH_OR_URL --output DIRECTORY [--config defaults.json] [--ranges ranges.json]',
  '       pnpm clip watch --input DIRECTORY --output DIRECTORY [--config defaults.json] [--ranges ranges.json]',
].join('\n');
const defaults = {
  origin: 'http://app.video-wizard.localhost:3000',
  engine: 'remotion',
  width: 1080,
  height: 1920,
  fps: 30,
  clipMs: 30000,
  maxClips: 3,
  captions: true,
  settleMs: 5000,
  pollMs: 2000,
  timeoutMs: 30 * 60 * 1000,
  ranges: [],
  templateRef: undefined,
};

function validateRanges(ranges) {
  if (
    !Array.isArray(ranges) ||
    ranges.length > 100 ||
    ranges.some(
      (range) =>
        !range ||
        Object.keys(range).length !== 2 ||
        !Number.isSafeInteger(range.startMs) ||
        !Number.isSafeInteger(range.endMs) ||
        range.startMs < 0 ||
        range.endMs <= range.startMs
    )
  )
    throw Error('Ranges must contain up to 100 pairs of integer startMs and endMs values.');
}

async function readConfig(file, rangeFile) {
  const overrides = file ? JSON.parse(await readFile(file, 'utf8')) : {};
  if (
    !overrides ||
    Array.isArray(overrides) ||
    typeof overrides !== 'object' ||
    Object.keys(overrides).some((key) => !Object.hasOwn(defaults, key))
  ) {
    throw Error('Invalid CLI configuration or unknown setting.');
  }
  const settings = { ...defaults, ...overrides };
  for (const key of [
    'width',
    'height',
    'fps',
    'clipMs',
    'maxClips',
    'settleMs',
    'pollMs',
    'timeoutMs',
  ]) {
    if (!Number.isSafeInteger(settings[key]) || settings[key] < 1) {
      throw Error(key + ' must be a positive integer.');
    }
  }
  if (
    typeof settings.origin !== 'string' ||
    !['remotion', 'hyperframes'].includes(settings.engine) ||
    settings.maxClips > 100 ||
    typeof settings.captions !== 'boolean'
  ) {
    throw Error('Invalid Studio origin, engine, clip limit, or captions setting.');
  }
  const template = settings.templateRef;
  if (
    template !== undefined &&
    (!template ||
      typeof template.id !== 'string' ||
      !Number.isSafeInteger(template.version) ||
      template.version < 1)
  ) {
    throw Error('templateRef must contain an id and a positive version.');
  }
  if (rangeFile) settings.ranges = JSON.parse(await readFile(rangeFile, 'utf8'));
  validateRanges(settings.ranges);
  settings.ranges = settings.ranges.map(({ startMs, endMs }) => ({ startMs, endMs }));
  return settings;
}

async function fileSignature(path) {
  const info = await stat(path, { bigint: true });
  if (!info.isFile()) throw Error('Input must be a regular video file.');
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}

async function fileHash(path, signal) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path, { signal })) hash.update(chunk);
  return hash.digest('hex');
}

async function readState(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

function chooseRanges(settings, duration) {
  if (!Number.isSafeInteger(duration) || duration <= 0)
    throw Error('Studio could not measure video duration.');
  if (settings.ranges.length) {
    if (settings.ranges.some(({ endMs }) => endMs > duration))
      throw Error('A range exceeds the video duration.');
    return settings.ranges;
  }
  return Array.from(
    { length: Math.min(settings.maxClips, Math.ceil(duration / settings.clipMs)) },
    (_, index) => ({
      startMs: index * settings.clipMs,
      endMs: Math.min((index + 1) * settings.clipMs, duration),
    })
  );
}

async function renderFile(
  { client, account, settings, output, stateDir, signal },
  input,
  expectedSignature
) {
  signal.throwIfAborted();
  const url = URL.parse(input);
  const local = !url || !['http:', 'https:'].includes(url.protocol);
  if (local && !videoTypes.has(extname(input).toLowerCase()))
    throw Error('Unsupported video filename extension.');
  const signature = local ? (expectedSignature ?? (await fileSignature(input))) : undefined;
  const hash = local ? await fileHash(input, signal) : undefined;
  if (local && (await fileSignature(input)) !== signature)
    throw Error('Input changed while being read.');
  const { origin, engine, width, height, fps, templateRef, captions, ranges, clipMs, maxClips } =
    settings;
  const key = digest(
    JSON.stringify({
      origin,
      account,
      ...(local ? { hash } : { url: url.href }),
      engine,
      width,
      height,
      fps,
      templateRef,
      captions,
      ranges,
      clipMs,
      maxClips,
    })
  );
  const statePath = join(stateDir, key + '.json');
  const lockPath = join(stateDir, key + '.lock');
  let lock;
  try {
    lock = await open(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') throw Error('This input is already locked. Check ' + lockPath);
    throw error;
  }

  try {
    const state = await readState(statePath);
    const save = async () => {
      const temporary = statePath + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(temporary, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
        await rename(temporary, statePath);
      } finally {
        await rm(temporary, { force: true });
      }
    };
    if (!state.asset) {
      const asset = await client.shorts(
        local ? { action: 'import-local', path: input } : { action: 'import-url', url: url.href }
      );
      if (local && (asset.hash !== hash || (await fileSignature(input)) !== signature))
        throw Error('Input changed during import or Studio resolved different bytes.');

      state.asset = asset;
      await save();
    }
    const intervals = chooseRanges(settings, state.asset.durationMs);
    if (!state.cues) {
      state.cues = captions
        ? (await client.shorts({ action: 'transcribe', assetId: state.asset.id })).cues
        : [];
      await save();
    }
    if (!state.clips) {
      if (state.creatingProjects) {
        throw Error(
          'Studio may already have created projects for this input. Inspect ' +
            statePath +
            ' before retrying.'
        );
      }
      signal.throwIfAborted();
      // This API has no idempotency key. A lost response must not create a second batch.
      state.creatingProjects = true;
      await save();
      if (signal.aborted) {
        delete state.creatingProjects;
        await save();
        signal.throwIfAborted();
      }
      let projects;
      try {
        projects = await client.shorts({
          action: 'create',
          input: {
            assetId: state.asset.id,
            engine,
            canvas: { width, height, fps },
            templateRef,
            ranges: intervals,
            sourceCaptions: state.cues,
          },
        });
      } catch (error) {
        if (error instanceof StudioHttpError && [400, 401, 404, 409].includes(error.status)) {
          delete state.creatingProjects;
          await save();
        }
        throw error;
      }
      if (
        !Array.isArray(projects) ||
        projects.length !== intervals.length ||
        projects.some((project) => !project.document?.id || !project.revision)
      ) {
        throw Error('Studio did not return a saved project for each clip.');
      }
      const sourceName = local ? input : url.pathname;
      const stem =
        basename(sourceName, extname(sourceName))
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 80) || 'clip';
      state.clips = projects.map((project, index) => ({
        projectId: project.document.id,
        revision: project.revision,
        filename: `${stem}-${key.slice(0, 16)}-${index + 1}.mp4`,
        attempt: 0,
      }));
      delete state.creatingProjects;
      await save();
    }

    for (const clip of state.clips) {
      signal.throwIfAborted();
      const destination = join(output, clip.filename);
      if (
        clip.sha256 &&
        (await fileHash(destination, signal).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        })) === clip.sha256
      ) {
        console.log(destination);
        continue;
      }
      if (!clip.jobId) {
        const job = await client.enqueue(clip.projectId, {
          baseRevision: clip.revision,
          idempotencyKey: digest(JSON.stringify([key, clip.projectId, clip.attempt])),
        });
        clip.jobId = job.id;
        await save();
      }
      const deadline = Date.now() + settings.timeoutMs;
      const timeoutError = () =>
        Error('Studio export did not finish before timeout. Rerun to resume.');
      while (true) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw timeoutError();
        const requestTimeout = AbortSignal.timeout(Math.min(remaining, 15 * 60 * 1000));
        const job = await client.job(clip.jobId, requestTimeout).catch((error) => {
          if (requestTimeout.aborted && !signal.aborted) throw timeoutError();
          throw error;
        });
        if (job.status === 'failed' || job.status === 'cancelled') {
          delete clip.jobId;
          clip.attempt++;
          await save();
          const detail = studioDetail(job.error);
          throw Error(
            `Studio export ${job.id ?? clip.projectId} ended with status ${job.status}. ${detail || 'Rerun to retry.'}`
          );
        }
        if (job.status === 'completed') {
          const artifact = job.artifacts.find(({ name }) => name === 'video.mp4');
          if (!/^[a-f0-9]{64}$/.test(artifact?.sha256 ?? ''))
            throw Error('Studio did not publish a verifiable MP4.');
          await client.download(clip.jobId, artifact.sha256, destination);
          clip.sha256 = artifact.sha256;
          await save();
          console.log(destination);
          break;
        }
        await sleep(Math.max(0, Math.min(settings.pollMs, deadline - Date.now())), undefined, {
          signal,
        });
      }
    }
  } finally {
    await lock.close();
    await rm(lockPath);
  }
}

async function watch(context, input) {
  const files = new Map();
  const { signal } = context;
  while (!signal.aborted) {
    const entries = await readdir(input, { withFileTypes: true });
    const present = new Set();
    for (const entry of entries) {
      if (signal.aborted) break;
      if (!entry.isFile() || !videoTypes.has(extname(entry.name).toLowerCase())) continue;
      const path = join(input, entry.name);
      present.add(path);
      try {
        const signature = await fileSignature(path);
        const previous = files.get(path);
        if (previous?.signature !== signature) {
          files.set(path, { signature, since: Date.now(), handled: false });
        } else if (!previous.handled && Date.now() - previous.since >= context.settings.settleMs) {
          await renderFile(context, path, signature);
          previous.handled = true;
        }
      } catch (error) {
        if (signal.aborted) break;
        if (error instanceof StudioHttpError && error.status === 401) {
          throw Error('Studio session expired. Run pnpm clip login and restart watch.', {
            cause: error,
          });
        }
        if (error.code !== 'ENOENT') console.error(`${path}: ${error.message}`);
        const previous = files.get(path);
        if (previous) previous.handled = true;
      }
    }
    for (const path of files.keys()) if (!present.has(path)) files.delete(path);
    if (!signal.aborted) {
      await sleep(context.settings.pollMs, undefined, { signal }).catch((error) => {
        if (!signal.aborted) throw error;
      });
    }
  }
}

async function main(signal) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: 'string' },
      output: { type: 'string' },
      config: { type: 'string' },
      ranges: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(usage);
  const [command] = positionals;
  if (
    positionals.length === 1 &&
    command === 'login' &&
    !values.input &&
    !values.output &&
    !values.ranges
  ) {
    const { origin } = await readConfig(values.config);
    const cookie = await studioClient(origin, undefined, signal).login((url, code) => {
      console.error('Open this URL in your browser to authorize Video Wizard CLI:');
      console.error(url);
      console.error('Confirm this code: ' + code);
    });
    const account = await studioClient(origin, cookie, signal).account();
    await saveSession(origin, cookie);
    console.log('Video Wizard CLI is signed in. Studio account ID: ' + account);
    return;
  }
  if (
    positionals.length !== 1 ||
    !['clip', 'watch'].includes(command) ||
    !values.input ||
    !values.output
  ) {
    throw Error(usage);
  }
  const settings = await readConfig(values.config, values.ranges);
  const inputUrl = URL.parse(values.input);
  const remote = inputUrl && ['http:', 'https:'].includes(inputUrl.protocol);
  if (remote && command === 'watch') throw Error('Watch requires a local input directory.');
  if (remote && (inputUrl.username || inputUrl.password))
    throw Error('URLs with embedded credentials are unsupported.');
  if (remote) inputUrl.hash = '';
  const input = remote ? inputUrl.href : await realpath(values.input);
  await mkdir(resolve(values.output), { recursive: true });
  const output = await realpath(values.output);
  if (input === output) throw Error('Input and output paths must differ.');
  if (command === 'watch' && !(await stat(input)).isDirectory())
    throw Error('Watch requires an input directory.');
  const stateDir = join(output, '.video-wizard');
  await mkdir(stateDir, { mode: 0o700, recursive: true });
  const {
    VIDEO_WIZARD_SESSION_COOKIE: explicitCookie,
    VIDEO_WIZARD_EMAIL: email,
    VIDEO_WIZARD_PASSWORD: password,
  } = process.env;
  const cookie =
    explicitCookie || (email && password ? undefined : await readSession(settings.origin));
  const client = studioClient(settings.origin, cookie, signal);
  const account = await client.account(email, password);
  const context = { client, account, settings, output, stateDir, signal };
  if (command === 'watch') await watch(context, input);
  else await renderFile(context, input);
}

const cancellation = new AbortController();
const cancel = () => cancellation.abort();
process.on('SIGINT', cancel);
process.on('SIGTERM', cancel);
main(cancellation.signal)
  .catch((error) => {
    if (cancellation.signal.aborted) {
      console.error('Cancelled. Rerun to resume.');
      process.exitCode = 130;
      return;
    }
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  });
