import type { ProjectRecord } from '@workspace/video-project';
import { verifyPausedSeek, test, expect, api, shot } from './fixtures';
test('plays and seeks an editable Remotion project with captions and an inspector', async ({
  studio: page,
}) => {
  const created = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
    title: 'Montaje técnico',
    engine: 'remotion',
  });
  const timing = {
    startMs: 0,
    endMs: 3000,
    visible: true,
    endAnchor: 'scene-end',
    box: { x: 50, y: 80, width: 750, height: 320 },
  };
  const scene = {
    id: 'scene',
    durationMs: 3000,
    layers: [
      { ...timing, id: 'title', type: 'text', text: 'Titular de prueba', zIndex: 0 },
      {
        ...timing,
        id: 'captions',
        type: 'captions',
        box: { x: 80, y: 1240, width: 860, height: 320 },
        zIndex: 1,
        cues: [{ id: 'cue', startMs: 100, endMs: 2800, text: 'Palabras de prueba' }],
      },
    ],
  };
  await api(page, '/api/studio/projects/' + created.document.id, 'PUT', {
    baseRevision: created.revision,
    document: { ...created.document, durationMs: 3000, scenes: [scene] },
  });
  await page.addInitScript(() =>
    window.addEventListener('message', (e) => {
      if (e.data?.type === 'studio.ready') document.documentElement.dataset.ready = 'yes';
      if (e.data?.type === 'studio.time')
        document.documentElement.dataset.time = String(e.data.timeMs);
    })
  );
  await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + created.document.id);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'yes', { timeout: 45000 });
  await page.getByRole('button', { name: 'Reproducir', exact: true }).click();
  await expect
    .poll(() => page.locator('html').getAttribute('data-time').then(Number))
    .toBeGreaterThan(250);
  await verifyPausedSeek(page, 'remotion', 'Palabras de prueba');
  await page.getByRole('button', { name: /Subtítulos.*Z/ }).click();
  await expect(page.getByRole('region', { name: 'Editor de subtítulos' })).toContainText(
    'Palabras de prueba'
  );
  await expect(page.getByRole('heading', { name: 'Inspector de capa' })).toBeVisible();
  await shot(page, 'remotion-captions', 1280);
});

test('mantiene la marca y los pins históricos al editar una plantilla y publicar un estilo posterior', async ({
  studio: page,
}) => {
  await api(page, '/api/studio/catalog', 'POST', {});
  const templateRef = { id: 'boletin-de-escenas', version: 1 };
  const styleRef = { id: 'noticias-liquid-glass', version: 3 };
  const p = await api<ProjectRecord>(
    page,
    '/api/studio/templates/' + templateRef.id + '/instantiate',
    'POST',
    {
      templateRef,
      styleRef,
      brandRef: { id: 'elfrontend', version: 1 },
      engine: 'remotion',
      content: { titular: 'Primera edición', detalle: 'Contenido editable' },
    }
  );
  const path = '/api/studio/projects/' + p.document.id;
  const doc = p.document;
  const revised = await api<ProjectRecord>(page, path, 'PUT', {
    baseRevision: p.revision,
    document: {
      ...doc,
      scenes: doc.scenes.map((s, i) =>
        i
          ? s
          : {
              ...s,
              layers: s.layers.map((l) =>
                l.type === 'text' ? { ...l, text: 'Titular revisado' } : l
              ),
            }
      ),
    },
  });
  const style = await api<import('@workspace/video-project').EntryOf<'style'>>(
    page,
    '/api/studio/libraries/style/' + styleRef.id + '/3'
  );
  await api(page, '/api/studio/library-editions', 'POST', {
    id: style.id,
    kind: 'style',
    version: 4,
    name: 'Edición posterior',
    family: style.family,
    tokens: {
      colors: {
        background: '#ffffff',
        foreground: '#111111',
        surface: '#eeeeee',
        accent: '#116677',
      },
      typography: { display: { fontFamily: 'sans-serif', weight: 700, cqw: 8, lineHeight: 1 } },
    },
    fonts: style.fonts,
    exposedRoles: style.exposedRoles,
  });
  await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + doc.id);
  await expect(page.getByLabel('Título del proyecto')).toHaveValue(doc.title);
  const reopened = await api<ProjectRecord>(page, path);
  expect(reopened.revision).toBe(revised.revision);
  expect(reopened.document.styleRef).toEqual(styleRef);
  expect(reopened.document.brandSnapshot).toEqual(doc.brandSnapshot);
  expect(doc.brandSnapshot?.ref).toEqual({ id: 'elfrontend', version: 1 });
  expect(reopened.document.scenes[0]).toMatchObject({
    templateRef,
    layers: [{ text: 'Titular revisado' }],
  });
});
