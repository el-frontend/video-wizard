import { randomUUID } from 'node:crypto';
import {
  componentExample,
  type ProjectRecord,
  type CompanionRequest,
} from '@workspace/video-project';
import { action, api, expect, test } from './fixtures';

test('conserva la propuesta aplicada y el recibo final con entrega controlada', async ({
  studio: page,
}) => {
  const blank = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
    engine: 'remotion',
    title: 'Componente técnico',
  });
  const path = '/api/studio/projects/' + blank.document.id;
  const p = await api<ProjectRecord>(page, path, 'PUT', {
    baseRevision: blank.revision,
    document: {
      ...blank.document,
      durationMs: 2000,
      scenes: [{ id: 'escena', durationMs: 2000, layers: [] }],
    },
  });
  const pair = await api<{ token: string }>(page, path + '/pairing', 'POST', {});
  const bindingId = randomUUID(),
    bind = await action<{ token: string }>('/api/studio/companion/bind', pair.token, {
      bindingId,
      provider: 'codex',
    });
  const req = await api<CompanionRequest>(page, path + '/requests', 'POST', {
    bindingId,
    provider: 'codex',
    engine: 'remotion',
    kind: 'component',
    message: 'Un titular editable',
    baseRevision: p.revision,
    idempotencyKey: randomUUID(),
    selection: { sceneId: p.document.scenes[0].id, layerId: null, captionId: null, timeMs: 0 },
  });
  const grant = await action<{ token: string }>(
    path + '/bindings/' + bindingId + '/dispatch',
    bind.token,
    { action: 'claim', requestId: req.id }
  );
  const example = componentExample('remotion');
  const proposal = await action<{ proposalId: string; diagnostics: { severity: string }[] }>(
    path + '/proposals',
    grant.token,
    {
      ...example,
      kind: 'component',
      engine: 'remotion',
      name: 'Titular técnico',
      baseRevision: p.revision,
      requestId: req.id,
      commands: [
        {
          type: 'add-layer',
          sceneId: p.document.scenes[0].id,
          layer: {
            id: 'titular',
            type: 'component',
            componentRef: { id: '$candidate', version: 1 },
            props: example.manifest.initialProps,
            box: { x: 30, y: 50, width: 400, height: 100 },
            startMs: 0,
            endMs: 1000,
            endAnchor: 'fixed',
            visible: true,
            zIndex: 1,
          },
        },
      ],
    }
  );
  expect(proposal.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  await action(path + '/requests/' + req.id + '/status', grant.token, { status: 'completed' });
  expect((await api<ProjectRecord>(page, path)).revision).toBe(p.revision);
  await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + p.document.id);
  await page.getByText('Revisar propuestas', { exact: true }).first().click();
  await page.getByLabel('Propuesta', { exact: true }).selectOption(proposal.proposalId);
  await page.getByRole('button', { name: 'Aplicar propuesta' }).click();
  await expect
    .poll(async () => (await api<ProjectRecord>(page, path)).revision)
    .not.toBe(p.revision);
  await page.reload();
  const receipts = await api<CompanionRequest[]>(page, path + '/requests');
  expect(receipts.find((r) => r.id === req.id)).toMatchObject({
    status: 'completed',
    proposalId: proposal.proposalId,
  });
  expect(
    (await api<ProjectRecord>(page, path)).document.scenes[0].layers.find((l) => l.id === 'titular')
  ).toMatchObject({ type: 'component', props: example.manifest.initialProps });
  await page.getByText('Revisar propuestas', { exact: true }).click();
  await page.getByLabel('Propuesta', { exact: true }).selectOption(proposal.proposalId);
  await page.getByRole('button', { name: 'Guardar en biblioteca' }).click();
  await expect(page.getByText('Versión guardada en biblioteca.')).toBeVisible();
  await page
    .getByRole('region', { name: 'Capas de la escena' })
    .getByRole('button', { name: /Z/ })
    .first()
    .click();
  await page.getByLabel('title', { exact: true }).fill('Edición en inspector');
  await page.getByRole('button', { name: 'Aplicar propiedades' }).click();
  await expect
    .poll(async () => {
      const layer = (await api<ProjectRecord>(page, path)).document.scenes[0].layers.find(
        (l) => l.type === 'component'
      );
      return layer?.props.title;
    })
    .toBe('Edición en inspector');
  await page.reload();
  expect((await api<ProjectRecord>(page, path)).document.scenes[0].layers[0]).toMatchObject({
    props: { title: 'Edición en inspector' },
  });
});

test('convierte el guion de un proyecto vacío en dos escenas tras la aprobación humana', async ({
  studio: page,
}) => {
  const blank = await api<ProjectRecord>(page, '/api/studio/projects', 'POST', {
    engine: 'remotion',
    title: 'Guion de dos escenas',
  });
  const path = '/api/studio/projects/' + blank.document.id;
  expect(blank.document.scenes).toEqual([]);
  const pair = await api<{ token: string }>(page, path + '/pairing', 'POST', {});
  const bindingId = randomUUID();
  const bind = await action<{ token: string }>('/api/studio/companion/bind', pair.token, {
    bindingId,
    provider: 'codex',
  });
  const script = 'El taller abre sus puertas.\nLa artesana presenta su primera pieza.';
  await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + blank.document.id);
  await page.getByText('Asistente de la conversación', { exact: true }).click();
  await page.getByLabel('Conversación vinculada').selectOption(bindingId);
  await page.getByLabel('Solicitud', { exact: true }).selectOption('storyboard');
  await page.getByLabel('Instrucciones para el chat').fill(script);
  await page.getByRole('button', { name: 'Enviar al chat vinculado' }).click();
  await expect
    .poll(async () => (await api<CompanionRequest[]>(page, path + '/requests')).length)
    .toBe(1);
  const grant = await action<{ token: string; request: CompanionRequest }>(
    path + '/bindings/' + bindingId + '/dispatch',
    bind.token,
    { action: 'claim' }
  );
  expect(grant.request).toMatchObject({
    kind: 'storyboard',
    message: script,
    baseRevision: blank.revision,
    selection: { sceneId: null },
  });
  const scenes = grant.request.message.split('\n').map((line, index) => ({
    id: 'escena-' + index,
    durationMs: 1500,
    editorial: { headline: line },
    layers: [
      {
        type: 'text',
        id: 'titulo-' + index,
        text: line,
        startMs: 0,
        endMs: 1500,
        endAnchor: 'scene-end',
        visible: true,
        zIndex: 0,
        box: { x: 20, y: 30, width: 600, height: 180 },
      },
    ],
  }));
  const proposal = await action<{ proposalId: string; diagnostics: { severity: string }[] }>(
    path + '/proposals',
    grant.token,
    {
      kind: 'storyboard',
      engine: grant.request.engine,
      requestId: grant.request.id,
      baseRevision: grant.request.baseRevision,
      commands: scenes.map((scene) => ({ type: 'add-scene', scene })),
    }
  );
  expect(proposal.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  await action(path + '/requests/' + grant.request.id + '/status', grant.token, {
    status: 'completed',
  });
  await page.getByText('Revisar propuestas', { exact: true }).first().click();
  await page.getByLabel('Propuesta', { exact: true }).selectOption(proposal.proposalId);
  await expect(page.getByText('Storyboard · 2 cambios')).toBeVisible();
  expect(await api<ProjectRecord>(page, path)).toMatchObject({
    revision: blank.revision,
    document: { scenes: [] },
  });
  await page.getByRole('button', { name: 'Aplicar propuesta' }).click();
  await expect
    .poll(async () => (await api<ProjectRecord>(page, path)).revision)
    .not.toBe(blank.revision);
  const applied = await api<ProjectRecord>(page, path);
  await page.reload();
  const reopened = await api<ProjectRecord>(page, path);
  expect(reopened.revision).toBe(applied.revision);
  expect(reopened.document.scenes).toMatchObject(scenes);
  const sequence = page.getByRole('region', { name: 'Secuencia de escenas' });
  for (const line of script.split('\n'))
    await expect(sequence.getByRole('button', { name: new RegExp(line) })).toBeVisible();
  const [receipt] = await api<CompanionRequest[]>(page, path + '/requests');
  expect(receipt).toMatchObject({
    id: grant.request.id,
    proposalId: proposal.proposalId,
    resultRevision: reopened.revision,
    status: 'completed',
  });
  const job = await api<{
    projectId: string;
    revision: string;
    snapshotHash: string;
    status: string;
  }>(page, path + '/exports', 'POST', {
    baseRevision: reopened.revision,
    idempotencyKey: randomUUID(),
  });
  expect(job).toMatchObject({
    projectId: blank.document.id,
    revision: reopened.revision,
    status: 'queued',
  });
  expect(job.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
  console.info('Storyboard admitido', {
    project: job.projectId,
    base: blank.revision,
    revision: job.revision,
    snapshot: job.snapshotHash,
  });
});
