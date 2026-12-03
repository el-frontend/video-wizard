import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

async function centerY(control: Locator) {
  const box = await control.boundingBox();
  if (!box) throw new Error('Expected a visible control.');
  return box.y + box.height / 2;
}

test('keeps project actions level and the file picker aligned with its label', async ({
  studio,
}) => {
  const origin = process.env.STUDIO_E2E_URL!;
  for (const width of [1280, 320]) {
    await studio.setViewportSize({ width, height: 900 });
    await studio.goto(origin + '/projects');
    await studio.evaluate(() => document.fonts.ready);
    const openImport = studio.getByRole('link', { name: 'Importar', exact: true });
    const newProject = studio.getByRole('link', { name: 'Nuevo proyecto' });
    expect(Math.abs((await centerY(openImport)) - (await centerY(newProject)))).toBeLessThan(1);

    await studio.goto(origin + '/assets');
    const upload = studio.getByText('Subir archivo', { exact: true });
    const picker = studio.getByLabel('Subir archivo');
    const icon = upload.locator('svg');
    expect(Math.abs((await centerY(icon)) - (await centerY(upload)))).toBeLessThan(1);
    await expect(picker).toBeInViewport();
    expect(Math.abs((await centerY(picker)) - (await centerY(upload)))).toBeLessThan(1);
    const chooser = studio.waitForEvent('filechooser');
    await picker.focus();
    await picker.press('Enter');
    expect((await chooser).isMultiple()).toBe(false);
  }
});

test('keeps the source switches on one line on a small phone', async ({ studio }) => {
  await studio.setViewportSize({ width: 320, height: 780 });
  await studio.goto(process.env.STUDIO_E2E_URL + '/subtitle-generator');
  const library = studio.getByRole('button', { name: 'Biblioteca', exact: true });
  const youtube = studio.getByRole('button', { name: 'YouTube', exact: true });
  await youtube.click();
  await expect(youtube).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.getByLabel('URL de YouTube')).toBeVisible();
  expect(Math.abs((await centerY(library)) - (await centerY(youtube)))).toBeLessThan(1);
});
