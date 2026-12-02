import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';

test('one-shot clips use Studio exports and resume without resubmitting', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'video-wizard-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = join(root, 'source.mp4');
  const output = join(root, 'output');
  const config = join(root, 'defaults.json');
  const rangesPath = join(root, 'ranges.json');
  const assetId = randomUUID();
  const projectId = randomUUID();
  const revision = randomUUID();
  const jobId = randomUUID();
  const artifact = process.env.VIDEO_WIZARD_TEST_MP4
    ? await readFile(process.env.VIDEO_WIZARD_TEST_MP4)
    : Buffer.from('rendered MP4 fixture');
  const hash = createHash('sha256').update(artifact).digest('hex');
  const calls = [];
  let failDownload = true;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString();
    const route = request.method + ' ' + request.url;
    calls.push({ route, body, cookie: request.headers.cookie });
    let data;
    switch (route) {
      case 'POST /api/auth/sign-in/email':
        response.setHeader('Set-Cookie', 'studio=test; Path=/; HttpOnly');
        response.end('{}');
        return;
      case 'GET /api/auth/get-session':
        response.end(JSON.stringify({ user: { id: 'test-account' } }));
        return;
      case 'POST /api/studio/shorts': {
        const input = JSON.parse(body);
        if (input.action === 'import-local') {
          data = {
            id: assetId,
            durationMs: 45000,
            hash: createHash('sha256')
              .update(await readFile(input.path))
              .digest('hex'),
          };
        } else if (input.action === 'import-url') {
          data = { id: assetId, durationMs: 45000, hash };
        } else {
          data =
            input.action === 'transcribe'
              ? { cues: [] }
              : [{ document: { id: projectId }, revision }];
        }
        break;
      }
      case 'POST /api/studio/projects/' + projectId + '/exports':
        data = { id: jobId };
        break;
      case 'GET /api/studio/exports/' + jobId:
        data = { status: 'completed', artifacts: [{ name: 'video.mp4', sha256: hash }] };
        break;
      case 'GET /api/studio/exports/' + jobId + '/artifacts/video.mp4':
        if (failDownload) response.writeHead(503).end();
        else response.end(artifact);
        return;
      default:
        response.writeHead(404).end();
        return;
    }
    response.end(JSON.stringify({ success: true, data }));
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  await writeFile(input, 'source');
  await writeFile(rangesPath, JSON.stringify([{ startMs: 12000, endMs: 17000 }]));
  await writeFile(
    config,
    JSON.stringify({
      origin: 'http://127.0.0.1:' + server.address().port,
      ranges: [{ startMs: 0, endMs: 5000 }],
      settleMs: 400,
      pollMs: 20,
    })
  );
  const run = async (source = input) => {
    const child = spawn(
      process.execPath,
      [
        'scripts/cli/clip.mjs',
        'clip',
        '--input',
        source,
        '--output',
        output,
        '--config',
        config,
        '--ranges',
        rangesPath,
      ],
      { env: { ...process.env, VIDEO_WIZARD_SESSION_COOKIE: 'studio=test' } }
    );
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    return { code: (await once(child, 'exit'))[0], stderr };
  };
  const failed = await run();
  assert.equal(failed.code, 1);
  assert.match(failed.stderr, /HTTP 503/);
  failDownload = false;
  const retried = await run();
  assert.equal(retried.code, 0, retried.stderr);
  const [filename] = (await readdir(output)).filter((name) => name.endsWith('.mp4'));
  assert.deepEqual(await readFile(join(output, filename)), artifact);
  assert.equal((await run()).code, 0);
  const writes = calls.filter(({ route }) => route.startsWith('POST'));
  assert.equal(writes.length, 4);
  assert.deepEqual(JSON.parse(writes[0].body), { action: 'import-local', path: input });
  assert.deepEqual(JSON.parse(writes[2].body).input.ranges, [{ startMs: 12000, endMs: 17000 }]);
  assert.equal(JSON.parse(writes[3].body).baseRevision, revision);
  assert.ok(calls.every((call) => call.cookie === 'studio=test'));

  const incoming = join(root, 'incoming');
  await mkdir(incoming);
  await writeFile(join(incoming, 'duplicate.mp4'), 'source');
  const copying = join(incoming, 'copying.mp4');
  await writeFile(copying, 'first');
  const watcher = spawn(
    process.execPath,
    [
      'scripts/cli/clip.mjs',
      'watch',
      '--input',
      incoming,
      '--output',
      output,
      '--config',
      config,
      '--ranges',
      rangesPath,
    ],
    {
      env: {
        ...process.env,
        VIDEO_WIZARD_SESSION_COOKIE: '',
        VIDEO_WIZARD_EMAIL: 'fixture@example.test',
        VIDEO_WIZARD_PASSWORD: 'fixture',
      },
    }
  );
  const exit = once(watcher, 'exit');
  let log = '';
  watcher.stdout.on('data', (chunk) => {
    log += chunk;
  });
  watcher.stderr.on('data', (chunk) => {
    log += chunk;
  });
  try {
    await sleep(170);
    assert.equal(
      calls.filter(
        ({ route, body }) =>
          route === 'POST /api/studio/shorts' && JSON.parse(body).action === 'import-local'
      ).length,
      1
    );
    await appendFile(copying, '-second');
    for (let tick = 0; !log.includes('copying-') && tick < 100; tick++) await sleep(20);
    assert.match(log, /copying-.*\.mp4/);
    const uploads = calls.filter(
      ({ route, body }) =>
        route === 'POST /api/studio/shorts' && JSON.parse(body).action === 'import-local'
    );
    assert.deepEqual(
      uploads.map(({ body }) => JSON.parse(body).path),
      [input, copying]
    );
  } finally {
    watcher.kill('SIGTERM');
    assert.equal((await exit)[0], 0, log);
  }
  const url = 'https://youtu.be/jNQXAC9IVRw';
  assert.equal((await run(url)).code, 0);
  assert.ok(calls.some(({ body }) => body === JSON.stringify({ action: 'import-url', url })));
});

test('login exchanges a browser-approved device code and reuses the CLI session', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'video-wizard-login-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const config = join(root, 'defaults.json');
  const calls = [];
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    calls.push({ path: request.url, body, cookie: request.headers.cookie });
    response.setHeader('Content-Type', 'application/json');
    switch (request.url) {
      case '/api/auth/device/code':
        response.end(
          JSON.stringify({
            device_code: 'secret-device-code',
            user_code: 'ABCD1234',
            expires_in: 30,
            interval: 1,
          })
        );
        return;
      case '/api/auth/device/token':
        if (calls.filter(({ path }) => path === request.url).length === 1) {
          response.writeHead(400).end(JSON.stringify({ error: 'authorization_pending' }));
          return;
        }
        response.setHeader('Set-Cookie', 'better-auth.session_token=cli-session; Path=/; HttpOnly');
        response.end(JSON.stringify({ access_token: 'secret-session-token' }));
        return;
      case '/api/auth/get-session':
        response.end(JSON.stringify({ user: { id: 'account' } }));
        return;
      default:
        response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  await writeFile(config, JSON.stringify({ origin }));
  const env = {
    ...process.env,
    XDG_CONFIG_HOME: root,
    VIDEO_WIZARD_SESSION_COOKIE: '',
    VIDEO_WIZARD_EMAIL: '',
    VIDEO_WIZARD_PASSWORD: '',
  };
  const run = async (args) => {
    const child = spawn(process.execPath, ['scripts/cli/clip.mjs', ...args, '--config', config], {
      env,
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    return { code: (await once(child, 'close'))[0], output };
  };
  const login = await run(['login']);
  assert.equal(login.code, 0, login.output);
  assert.ok(login.output.includes(origin + '/cli/authorize?user_code=ABCD1234'));
  assert.doesNotMatch(login.output, /secret-device-code|secret-session-token|cli-session/);
  assert.equal(calls[0].cookie, undefined);
  assert.equal(JSON.parse(calls[1].body).device_code, 'secret-device-code');
  assert.equal(calls.at(-1).cookie, 'better-auth.session_token=cli-session');

  const input = join(root, 'sample.mp4');
  await writeFile(input, 'fixture');
  const clip = await run(['clip', '--input', input, '--output', join(root, 'output')]);
  assert.equal(clip.code, 1);
  assert.match(clip.output, /Studio POST .*shorts returned HTTP 404/);
  assert.equal(calls.at(-1).cookie, 'better-auth.session_token=cli-session');
});

test('bounds status polling, releases the lock on SIGINT and stops watch on a revoked session', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'video-wizard-recovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = join(root, 'source.mp4');
  const config = join(root, 'defaults.json');
  const output = join(root, 'output');
  const source = 'fixture source';
  let jobResponse;
  let onPoll;
  let revoked = false;
  const server = createServer(async (request, response) => {
    const reply = (data) => response.end(JSON.stringify({ success: true, data }));
    if (request.url === '/api/auth/get-session') {
      response.end(JSON.stringify({ user: { id: 'test-account' } }));
      return;
    }
    if (revoked) {
      response.writeHead(401).end();
      return;
    }
    if (request.url === '/api/studio/shorts') {
      let body = '';
      for await (const chunk of request) body += chunk;
      if (JSON.parse(body).action === 'import-local') {
        reply({
          id: 'asset',
          durationMs: 1000,
          hash: createHash('sha256').update(source).digest('hex'),
        });
      } else {
        reply([{ document: { id: 'project' }, revision: 'revision' }]);
      }
      return;
    }
    if (request.method === 'POST') {
      reply({ id: 'job' });
      return;
    }
    jobResponse = response;
    onPoll?.();
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  await writeFile(input, source);
  const configure = (timeoutMs) =>
    writeFile(
      config,
      JSON.stringify({
        origin: 'http://127.0.0.1:' + server.address().port,
        captions: false,
        timeoutMs,
        settleMs: 10,
        pollMs: 10,
      })
    );
  const run = (command, path) => {
    const child = spawn(
      process.execPath,
      ['scripts/cli/clip.mjs', command, '--input', path, '--output', output, '--config', config],
      { env: { ...process.env, VIDEO_WIZARD_SESSION_COOKIE: 'studio=test' } }
    );
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    return {
      child,
      result: once(child, 'close').then(([code]) => ({ code, stderr })),
    };
  };

  await configure(60);
  const deadline = run('clip', input);
  try {
    const result = await Promise.race([deadline.result, sleep(1100).then(() => null)]);
    assert.ok(result, 'CLI must abort a hanging response at the export deadline');
    assert.equal(result.code, 1);
    assert.match(result.stderr, /Rerun to resume/);
  } finally {
    if (deadline.child.exitCode === null) deadline.child.kill('SIGINT');
    await deadline.result;
    jobResponse?.destroy();
  }

  await configure(10_000);
  const poll = new Promise((resolve) => {
    onPoll = resolve;
  });
  const interrupted = run('clip', input);
  try {
    await Promise.race([
      poll,
      sleep(2000).then(() => {
        throw Error('CLI did not poll the saved job');
      }),
    ]);
    interrupted.child.kill('SIGINT');
    assert.equal((await interrupted.result).code, 130);
    assert.ok(
      (await readdir(join(output, '.video-wizard'))).every((name) => !name.endsWith('.lock'))
    );
  } finally {
    if (interrupted.child.exitCode === null) interrupted.child.kill('SIGINT');
    await interrupted.result;
    jobResponse?.destroy();
  }

  revoked = true;
  const watcher = run('watch', root);
  try {
    const result = await Promise.race([watcher.result, sleep(1600).then(() => null)]);
    assert.ok(result, 'Watch must stop when Studio rejects the session');
    assert.equal(result.code, 1);
    assert.match(result.stderr, /login and restart watch/);
  } finally {
    if (watcher.child.exitCode === null) watcher.child.kill('SIGTERM');
    await watcher.result;
  }
});
