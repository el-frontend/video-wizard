import { test as base, expect, type Page, type BrowserContext } from '@playwright/test';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { request } from 'node:http';
export { expect };
let cookies: Awaited<ReturnType<BrowserContext['cookies']>> | undefined;
export const test = base.extend<{ studio: Page }>({
  studio: async ({ page }, runTest) => {
    const url = process.env.STUDIO_E2E_URL!;
    if (cookies) {
      await page.context().addCookies(cookies);
    } else {
      await page.goto(url + '/signin');
      const success = await page.evaluate(
        async ({ email, password }) => {
          const r = await fetch('/api/auth/sign-in/email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });
          return r.ok;
        },
        { email: process.env.STUDIO_E2E_EMAIL, password: process.env.STUDIO_E2E_PASSWORD }
      );
      expect(success).toBe(true);
      cookies = await page.context().cookies();
    }
    await page.goto(url + '/projects');
    await runTest(page);
  },
});
export async function api<T>(page: Page, path: string, method = 'GET', body?: unknown): Promise<T> {
  const result = await page.evaluate(
    async ({ path, method, body }) => {
      const r = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      return { status: r.status, json: await r.json() };
    },
    { path, method, body }
  );
  expect(result.status, JSON.stringify(result.json.error)).toBeLessThan(300);
  return result.json.data;
}
export async function shot(page: Page, name: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({
    path: join(process.env.STUDIO_E2E_EVIDENCE!, name + '-' + width + '.png'),
  });
}

// Simulate only the provider response. Authentication, staging, application and receipts use HTTP.
export async function action<T>(
  path: string,
  token: string,
  body: unknown,
  upload = false
): Promise<T> {
  const origin = new URL(process.env.STUDIO_E2E_URL!);
  const payload = upload ? (body as Buffer) : Buffer.from(JSON.stringify(body));
  const response = await new Promise<{ status: number; body: string }>((done, reject) => {
    const call = request(
      {
        hostname: '127.0.0.1',
        port: origin.port,
        path,
        method: 'POST',
        headers: {
          host: origin.host,
          authorization: 'Bearer ' + token,
          'content-type': upload ? 'audio/mpeg' : 'application/json',
          'content-length': payload.length,
          ...(upload && { 'x-studio-filename': 'voz.mp3' }),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () =>
          done({ status: res.statusCode!, body: Buffer.concat(chunks).toString() })
        );
      }
    );
    call.on('error', reject);
    call.end(payload);
  });
  const result = JSON.parse(response.body);
  expect(response.status, result.error).toBeLessThan(300);
  return result.data;
}

export async function verifyPausedSeek(
  page: Page,
  engine: 'remotion' | 'hyperframes',
  cue: string
) {
  const slider = page.getByRole('slider', { name: 'Posición de reproducción' });
  const clock = async () => Number(await page.locator('html').getAttribute('data-time'));
  await page.getByRole('button', { name: 'Pausar', exact: true }).click();
  // Leave enough time to expose a clock that is still running.
  await page.waitForTimeout(150);
  const paused = await clock();
  await page.waitForTimeout(220);
  expect(await clock()).toBe(paused);
  await slider.press('Home');
  await expect.poll(clock).toBe(0);
  const viewport = page.locator('.studio-stage iframe').first();
  const shell = viewport.contentFrame();
  const composition = engine === 'hyperframes' ? shell.frameLocator('iframe') : shell;
  const caption = composition.getByText(cue, { exact: true });
  await expect(caption).toBeHidden();
  const initial = await viewport.screenshot();

  // Both fixtures have a caption on frame 30 (1000 ms at 30 fps) and none on frame zero.
  await slider.fill('1000');
  await expect.poll(clock).toBe(1000);
  await expect(caption).toBeVisible();
  const target = await viewport.screenshot();
  const cueBox = await caption.boundingBox();
  if (!cueBox) throw new Error('El subtítulo debe tener un área visible en el preview.');
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const clip = { ...cueBox, x: cueBox.x + scroll.x, y: cueBox.y + scroll.y };
  const cuePixels = await page.screenshot({ clip });

  await slider.press('End');
  await expect.poll(clock).toBe(2967);
  await slider.press('Home');
  await expect.poll(clock).toBe(0);
  await expect(caption).toBeHidden();
  await expect.poll(async () => (await viewport.screenshot()).equals(initial)).toBe(true);
  const restored = await viewport.screenshot();
  expect(restored.equals(initial)).toBe(true);
  expect(
    (await page.screenshot({ clip })).equals(cuePixels),
    'El área del subtítulo debe cambiar'
  ).toBe(false);
  const folder = process.env.STUDIO_E2E_EVIDENCE!;
  await writeFile(join(folder, engine + '-seek-0.png'), initial);
  await writeFile(join(folder, engine + '-seek-1000.png'), target);
  await writeFile(join(folder, engine + '-seek-restored.png'), restored);
}
