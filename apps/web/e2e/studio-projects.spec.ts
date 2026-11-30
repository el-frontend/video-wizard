import type { ProjectRecord } from '@workspace/video-project';
import { test, expect, api, shot } from './fixtures';
test('recovers a local draft after reload, compares the remote head, saves a separate copy and restores a historic revision', async ({
  studio: page,
}) => {
  const p = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
    title: 'Edición inicial',
    engine: 'remotion',
  });
  const path = '/api/studio/projects/' + p.document.id,
    url = process.env.STUDIO_E2E_URL + '/designer/' + p.document.id;
  await page.goto(url);
  // Keep the local debounce pending while a second writer advances the authenticated API.
  await page.getByLabel('Título del proyecto').fill('Mi borrador local');
  await api(page, path, 'PUT', {
    baseRevision: p.revision,
    document: { ...p.document, title: 'Edición remota' },
  });
  await expect(page.getByRole('region', { name: 'Comparar revisiones' })).toContainText(
    'Edición remota'
  );
  page.on('dialog', (d) => d.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Recuperar borrador' }).click();
  await expect(page.getByLabel('Título del proyecto')).toHaveValue('Mi borrador local');
  await shot(page, 'conflict', 800);
  await shot(page, 'conflict', 1024);
  await page.getByRole('button', { name: 'Guardar borrador como copia' }).click();
  await expect(page).not.toHaveURL(url);
  await expect(page.getByLabel('Título del proyecto')).toHaveValue('Mi borrador local');
  const head = await api<ProjectRecord>(page, path);
  expect(head.document.title).toBe('Edición remota');
  await page.goto(url);
  await page.getByText('Historial de revisiones', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Restaurar revisión 2' })).toBeVisible();
  await shot(page, 'history', 1440);
  await page.getByRole('button', { name: 'Restaurar revisión 2' }).click();
  await expect(page.getByLabel('Título del proyecto')).toHaveValue('Edición inicial');
  expect((await api<ProjectRecord>(page, path)).revision).not.toBe(p.revision);
});

test('acorta una escena vacía y conserva su capa ajustada al guardar y reabrir', async ({
  studio: page,
}) => {
  const blank = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
    engine: 'remotion',
    title: 'Duración de montaje',
  });
  const path = '/api/studio/projects/' + blank.document.id;
  await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + blank.document.id);
  await page.getByRole('button', { name: 'Añadir escena' }).click();
  await page.getByText('Duración de la escena', { exact: true }).click();
  const field = page.getByLabel('Duración propuesta (ms)');
  await expect(field).toHaveValue('5000');
  await field.fill('3000');
  await field.press('Enter');
  await page.getByRole('button', { name: 'Aplicar duración' }).click();
  await expect
    .poll(async () => (await api<ProjectRecord>(page, path)).document.durationMs)
    .toBe(3000);
  await page.reload();
  await page.getByText('Duración de la escena', { exact: true }).click();
  await expect(field).toHaveValue('3000');
  await page.getByRole('button', { name: 'Añadir título' }).click();
  await field.fill('2000');
  await field.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'capa 1' })).toContainText('fin 3000 ms');
  await page
    .getByRole('region', { name: 'Capas de la escena' })
    .getByRole('button', { name: /Título.*Z/ })
    .click();
  const end = page.getByLabel('Fin (ms)', { exact: true });
  await end.fill('1900');
  await end.press('Enter');
  await page.getByRole('button', { name: 'Aplicar duración' }).click();
  await expect
    .poll(async () => (await api<ProjectRecord>(page, path)).document.durationMs)
    .toBe(2000);
  await page.reload();
  await page.getByText('Duración de la escena', { exact: true }).click();
  await expect(field).toHaveValue('2000');
  expect((await api<ProjectRecord>(page, path)).document.scenes[0]).toMatchObject({
    durationMs: 2000,
    layers: [{ type: 'text', text: 'Título', startMs: 0, endMs: 1900, endAnchor: 'fixed' }],
  });
});
