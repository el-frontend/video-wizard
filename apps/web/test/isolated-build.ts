import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
export async function isolatedBuild(root: string, space: string, env: NodeJS.ProcessEnv) {
  const supplied = process.env.STUDIO_E2E_BUILD;
  if (supplied) {
    const path = await realpath(supplied);
    if (path === root || !(await stat(join(path, '.d6-isolated-build'))).isFile())
      throw Error('Expected a dedicated build copy');
    return path;
  }
  const copy = join(space, 'build');
  await mkdir(copy);
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  }).split('\0');
  for (const name of files.filter((f) =>
    /^(apps\/web\/|packages\/|pnpm-workspace.yaml$|pnpm-lock.yaml$|package.json$)/.test(f)
  )) {
    const target = join(copy, name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(root, name), target);
  }
  const modules = execFileSync('git', ['ls-files', 'packages/*/package.json'], {
    cwd: root,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .map((path) => join(dirname(path), 'node_modules'));
  for (const name of ['node_modules', 'apps/web/node_modules', ...modules]) {
    if (await stat(join(root, name)).catch(() => null))
      await cp(join(root, name), join(copy, name), { recursive: true, verbatimSymlinks: true });
  }
  execFileSync('pnpm', ['build'], { cwd: join(copy, 'apps/web'), env, stdio: 'inherit' });
  await writeFile(join(copy, '.d6-isolated-build'), '1', { mode: 0o600 });
  return copy;
}
export function rendererSourceMounts(root: string) {
  return [
    'apps/remotion-server/server',
    'apps/hyperframes-worker/src',
    'packages/hyperframes-compositions/src',
    'packages/remotion-compositions/src',
    'packages/video-project/src',
    'packages/render-contract/src',
    'packages/render-contract/package.json',
    'packages/service-auth/src',
  ].flatMap((name) => [
    '--mount',
    'type=bind,source=' + join(root, name) + ',target=/app/' + name + ',readonly',
  ]);
}
