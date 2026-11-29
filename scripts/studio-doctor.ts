import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { get as getHttp } from 'node:http';
import { get as getHttps } from 'node:https';
import { promisify } from 'node:util';

const run = promisify(execFile);
async function version(name: string, command: string, args: string[]) {
  try {
    const { stdout } = await run(command, args, { timeout: 5000 });
    return { name, available: true, version: stdout.trim().split('\n')[0] };
  } catch {
    return { name, available: false };
  }
}
function installed(name: string, workspace: string) {
  try {
    const require = createRequire(resolve(workspace, 'package.json'));
    return { name, installedVersion: require(name + '/package.json').version as string };
  } catch {
    return { name, installedVersion: null };
  }
}
async function health(name: string, base: string, endpoint: string, expected?: string) {
  try {
    const url = new URL(endpoint, base);
    const target = new URL(url);
    if (url.hostname.endsWith('.localhost')) target.hostname = '127.0.0.1';
    const response = await new Promise<{ status: number; text: string }>((done, reject) => {
      const get = target.protocol === 'https:' ? getHttps : getHttp;
      const req = get(
        target,
        { headers: { host: url.host }, signal: AbortSignal.timeout(3000) },
        (res) => {
          let text = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            if (text.length < 150000) text += chunk;
          });
          res.on('end', () => done({ status: res.statusCode!, text }));
          res.on('error', reject);
        }
      );
      req.on('error', reject);
    });
    const ok =
      response.status === 200 &&
      (expected
        ? JSON.parse(response.text).status === expected
        : response.text.includes('Video Wizard'));
    return { name, available: ok, http: response.status, version: null };
  } catch {
    return { name, available: false, version: null };
  }
}
async function main() {
  const commands = await Promise.all([
    version('Node', process.execPath, ['--version']),
    version('pnpm', 'pnpm', ['--version']),
    version('FFmpeg', 'ffmpeg', ['-version']),
    version('ffprobe', 'ffprobe', ['-version']),
    version('Codex', 'codex', ['--version']),
    version('Claude', 'claude', ['--version']),
  ]);
  const packages = [
    installed('remotion', 'apps/web'),
    installed('hyperframes', 'packages/hyperframes-compositions'),
    installed('gsap', 'packages/hyperframes-compositions'),
    installed('next', 'apps/web'),
  ];
  const services = await Promise.all([
    health(
      'Web',
      process.env.STUDIO_DOCTOR_WEB ||
        process.env.BETTER_AUTH_URL ||
        'http://app.video-wizard.localhost:3000',
      '/signin'
    ),
    health('Renderer', process.env.REMOTION_SERVER_URL || 'http://127.0.0.1:3001', '/health', 'ok'),
    health(
      'Python',
      process.env.PYTHON_ENGINE_INTERNAL_URL || 'http://127.0.0.1:8000',
      '/health',
      'healthy'
    ),
  ]);
  console.log(
    JSON.stringify(
      {
        commands,
        packages,
        services,
        providerAuthentication: 'Sin comprobar',
        worker: 'Comprobar mediante la publicación de una revisión',
        serviceVersion: 'Los endpoints de salud actuales no declaran versión.',
      },
      null,
      2
    )
  );
  process.exitCode =
    commands.slice(0, 4).every((c) => c.available) &&
    packages.every((p) => p.installedVersion) &&
    services.every((s) => s.available)
      ? 0
      : 1;
}
void main();
