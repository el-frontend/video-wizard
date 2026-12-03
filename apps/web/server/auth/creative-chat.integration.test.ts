import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { authFixture } from './auth-test-fixture';
import { studioCreativeTurns, users } from '@/server/db/schema';
import { CreativeChatService } from '@/server/services/studio/creative-chat-service';
import { ProjectService } from '@/server/services/studio/project-service';
import { RequestService } from '@/server/services/studio/request-service';

let fixture: Awaited<ReturnType<typeof authFixture>>;
beforeAll(async () => {
  fixture = await authFixture();
});
afterAll(async () => fixture?.close());

it('queues the first creative message and persists a reply from its explicitly linked session', async () => {
  const owner = randomUUID();
  await fixture.db
    .insert(users)
    .values({ id: owner, name: 'Creator', email: 'creative@example.test' });
  const project = await new ProjectService(fixture.db).create(owner, {
    title: 'Draft',
    engine: 'remotion',
  });
  const id = project.document.id;
  const chat = new CreativeChatService(fixture.db);
  await expect(chat.list(randomUUID(), id)).rejects.toThrow('Proyecto no encontrado');

  const requests = new RequestService(fixture.db);
  const pair = await requests.pairing(owner, id);
  const bindingId = randomUUID();
  const binding = await requests.bind(pair.token, { bindingId, provider: 'codex' });
  for (const creative of [undefined, true] as const) {
    const request = await requests.create(owner, id, {
      provider: 'codex',
      bindingId,
      baseRevision: project.revision,
      engine: 'remotion',
      kind: 'storyboard',
      selection: { sceneId: null, layerId: null, captionId: null, timeMs: 0 },
      message: 'Continue the draft',
      idempotencyKey: randomUUID(),
      ...(creative && { creative }),
    });
    const grant = (await requests.claim(binding.token, id, bindingId, request.id))!;
    if (!creative) {
      await expect(requests.creativeHistory(grant.token, id, request.id)).rejects.toThrow();
      continue;
    }
    expect(await requests.creativeHistory(grant.token, id, request.id)).toEqual([]);
    const reply = { id: randomUUID(), message: 'Here is the revised hook.' };
    await requests.creativeReply(grant.token, id, request.id, async () => reply);
    await requests.creativeReply(grant.token, id, request.id, async () => reply);
    expect(await chat.list(owner, id)).toMatchObject([
      { source: 'codex', prompt: 'Continue the draft', reply: reply.message },
    ]);
    expect(
      await requests.report(grant.token, id, request.id, { status: 'completed' })
    ).toMatchObject({ status: 'completed' });
    await expect(requests.creativeHistory(grant.token, id, request.id)).rejects.toThrow();
  }
});

it('keeps the first idea across retries and queues it once for the first explicitly linked session', async () => {
  const owner = randomUUID();
  await fixture.db
    .insert(users)
    .values({ id: owner, name: 'Cabina', email: 'cabina@example.test' });
  const projects = new ProjectService(fixture.db);
  const firstIdea = { id: randomUUID(), message: 'Una película sobre el sonido del hielo.' };
  const input = { title: 'Hielo', engine: 'hyperframes', firstIdea };
  const [record, retry] = await Promise.all([
    projects.create(owner, input),
    projects.create(owner, input),
  ]);
  const project = record.document.id;
  expect(retry.revision).toBe(record.revision);
  await expect(projects.create(owner, { ...input, engine: 'remotion' })).rejects.toThrow();
  const chat = new CreativeChatService(fixture.db);
  expect(await chat.list(owner, project)).toMatchObject([
    { prompt: firstIdea.message, status: 'draft' },
  ]);
  await expect(projects.create(randomUUID(), input)).rejects.toThrow(
    'Este identificador ya corresponde a otro proyecto.'
  );
  const requests = new RequestService(fixture.db);
  const [first, second] = await Promise.all([
    requests.pairing(owner, project),
    requests.pairing(owner, project),
  ]);
  const [codex, claude] = await Promise.all([
    requests.bind(first.token, { bindingId: randomUUID(), provider: 'codex' }),
    requests.bind(second.token, { bindingId: randomUUID(), provider: 'claude' }),
  ]);
  const receipts = await requests.list(owner, project);
  expect(receipts).toMatchObject([
    { message: firstIdea.message, baseRevision: record.revision, creative: true },
  ]);
  const request = receipts[0]!;
  // An offline companion can claim a queued message later.
  await fixture.db
    .update(studioCreativeTurns)
    .set({ createdAt: new Date(Date.now() - 60 * 60_000) })
    .where(eq(studioCreativeTurns.requestId, request.id));
  expect(await chat.list(owner, project)).toMatchObject([{ status: 'queued' }]);
  const binding = request.bindingId === codex.bindingId ? codex : claude;
  const grant = (await requests.claim(binding.token, project, binding.bindingId, request.id))!;
  await expect(
    requests.report(grant.token, project, request.id, { status: 'completed' })
  ).rejects.toThrow();
  const reply = { id: randomUUID(), message: 'Abrimos con un plano del lago.' };
  const submissions = [reply, { ...reply, id: randomUUID() }];
  const deliveries = await Promise.allSettled(
    submissions.map((input) =>
      requests.creativeReply(grant.token, project, request.id, async () => input)
    )
  );
  expect(deliveries.map((delivery) => delivery.status).sort()).toEqual(['fulfilled', 'rejected']);
  const accepted =
    submissions[deliveries.findIndex((delivery) => delivery.status === 'fulfilled')]!;
  await requests.creativeReply(grant.token, project, request.id, async () => accepted);
  expect(await chat.list(owner, project)).toMatchObject([
    { prompt: firstIdea.message, requestId: request.id, reply: reply.message },
  ]);
  const edited = await projects.save(owner, project, {
    baseRevision: record.revision,
    document: { ...record.document, title: 'Lago' },
  });
  expect((await projects.create(owner, input)).revision).toBe(edited.revision);
  expect((await projects.getRevision(owner, project, record.revision)).document.title).toBe(
    'Hielo'
  );
  await expect(projects.getRevision(randomUUID(), project, record.revision)).rejects.toThrow(
    'Proyecto no encontrado'
  );
});
