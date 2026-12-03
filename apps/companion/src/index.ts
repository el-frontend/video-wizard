import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { StudioApi } from './api-client';
import { privateJson, savePrivate } from './private-files';
import { PairedSchema, dispatchPending, type Pair } from './request-dispatcher';
import { runAction } from './action-client';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { BindingStore } from './binding-store';
import { ClaudeTransport } from './claude-provider';
import { CodexTransport } from './codex-provider';
import { SessionIdSchema, type Binding } from './protocol';

export { BindingStore } from './binding-store';
export { ClaudeTransport } from './claude-provider';
export { CodexTransport } from './codex-provider';
export {
  RequestEnvelopeSchema,
  type AssistantTransport,
  type Binding,
  type DeliveryReceipt,
  type RequestEnvelope,
  type TransportCapabilities,
} from './protocol';

const checkout = fileURLToPath(new URL('../../../', import.meta.url));

export function openLocalBindings() {
  return BindingStore.open({ workspace: checkout });
}

const CodexBindingFileSchema = z.object({
  codexThreadId: SessionIdSchema,
  workspace: z.string(),
});

export async function bindCodexSessionFile(store: BindingStore, file: string) {
  const trusted = CodexBindingFileSchema.parse(await privateJson(file));
  if ((await realpath(trusted.workspace)) !== store.workspace)
    throw new Error('Codex binding belongs to another workspace');
  return store.create('codex', trusted.codexThreadId);
}

function printBinding(binding: Binding) {
  const { id, provider } = binding;
  console.log(JSON.stringify({ bindingId: id, provider }));
}

const usage =
  'Uso: node scripts/local-studio.mjs companion <connect|bind|migrate|pair|dispatch|watch|action|status> [--config-dir DIRECTORIO]. Consulta docs/companion.md.';

async function pairBinding(
  store: BindingStore,
  binding: Binding,
  api: StudioApi,
  token: string,
  expectedProject?: string
) {
  const response = await api.call<Record<string, unknown>>(
    'POST',
    '/api/studio/companion/bind',
    token,
    { bindingId: binding.id, provider: binding.provider }
  );
  const pair = PairedSchema.parse({ ...response, origin: api.origin });
  if (
    (expectedProject && pair.projectId !== expectedProject) ||
    pair.bindingId !== binding.id ||
    pair.provider !== binding.provider
  )
    throw Error('Emparejamiento no válido.');
  await savePrivate(
    join(store.directory, 'pairs'),
    pair.projectId + '-' + binding.id + '.json',
    pair
  );
  return pair;
}

async function deliver(
  store: BindingStore,
  binding: Binding,
  pair: Pair,
  watch: boolean,
  requestId?: string
) {
  const transport =
    binding.provider === 'claude'
      ? new ClaudeTransport({ store })
      : new CodexTransport({ workspace: store.workspace });
  const api = new StudioApi(pair.origin);
  const dispatch = () =>
    dispatchPending(
      api,
      pair,
      binding,
      transport,
      (grant) =>
        savePrivate(join(store.directory, 'attempts'), grant.request.id + '.json', {
          origin: pair.origin,
          grant,
        }),
      requestId,
      store.directory
    );
  if (watch) {
    if (requestId) throw Error('watch procesa todas las solicitudes del vínculo.');
    console.error('Vinculado. Deja esta terminal abierta para recibir mensajes de Video Wizard.');
    for (;;) {
      const result = await dispatch();
      if (result) console.log(JSON.stringify(result));
      await delay(2500);
    }
  }
  console.log(JSON.stringify(await dispatch()));
}

async function connect(
  store: BindingStore,
  api: StudioApi,
  provider: 'codex' | 'claude',
  existing?: string,
  resumeSession = false
) {
  const input = createInterface({ input: process.stdin, terminal: false });
  const lines = input[Symbol.asyncIterator]();
  async function read(label: string) {
    console.error(label);
    const reply = await lines.next();
    if (reply.done) throw Error('Faltan datos de vinculación.');
    return reply.value.trim();
  }
  let token: string;
  let sessionId: string | undefined;
  try {
    token = z
      .string()
      .regex(/^vw_pair_[A-Za-z0-9_-]{43}$/)
      .parse(await read('Pega el código de Video Wizard y presiona Enter.'));
    if (!existing && (provider === 'codex' || resumeSession))
      sessionId = SessionIdSchema.parse(
        await read(
          'Pega el ID de tu conversación de ' +
            (provider === 'codex' ? 'Codex' : 'Claude Code') +
            ' y presiona Enter.'
        )
      );
  } finally {
    input.close();
  }
  let binding: Binding | null;
  if (existing) {
    binding = await store.get(existing);
  } else if (provider === 'codex' && sessionId) {
    binding = await store.create('codex', sessionId);
  } else {
    const claude = new ClaudeTransport({ store });
    const result = sessionId
      ? await claude.bindExistingSession(
          sessionId,
          'Vincula esta conversación al chat de Video Wizard. Responde solo «Sesión vinculada» sin usar herramientas.'
        )
      : await claude.bindManagedSession(
          'Abre una sesión para el chat de Video Wizard. Responde solo «Sesión vinculada» sin usar herramientas.'
        );
    if (!result.binding || result.status !== 'sent') {
      console.error(result.notice ?? 'Claude Code no confirmó la sesión.');
      process.exitCode = 1;
      return;
    }
    binding = result.binding;
  }
  if (!binding || binding.provider !== provider) throw Error('Vínculo no disponible.');
  const pair = await pairBinding(store, binding, api, token);
  await deliver(store, binding, pair, true);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      'session-file': { type: 'string' },
      'binding-id': { type: 'string' },
      'resume-session': { type: 'boolean' },
      'config-dir': { type: 'string' },
      'legacy-dir': { type: 'string' },
      file: { type: 'string' },
      origin: { type: 'string' },
      'project-id': { type: 'string' },
      'request-id': { type: 'string' },
      approved: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const store = await BindingStore.open({ workspace: checkout, dataDir: values['config-dir'] });
  const [command, provider, ...extra] = positionals;
  if (
    values['resume-session'] &&
    (command !== 'connect' || provider !== 'claude' || values['binding-id'])
  ) {
    console.error(
      'Usa --resume-session con connect claude para elegir una conversación por su ID local.'
    );
    process.exitCode = 1;
    return;
  }
  if (
    command === 'connect' &&
    (provider === 'codex' || provider === 'claude') &&
    values.origin &&
    !extra.length
  )
    return connect(
      store,
      new StudioApi(values.origin),
      provider,
      values['binding-id'],
      values['resume-session']
    );
  if (command === 'migrate' && values['binding-id']) {
    printBinding(
      await store.migrate(
        values['binding-id'],
        values['legacy-dir'] ??
          process.env.STUDIO_DATA_DIR ??
          join(store.workspace, '.studio-data/companion')
      )
    );
    return;
  }
  if (command === 'action' && provider && extra.length === 1) {
    console.log(
      JSON.stringify(
        await runAction(store.directory, provider, extra[0]!, values.file, values.approved)
      )
    );
    return;
  }
  if (
    (command === 'pair' || command === 'dispatch' || command === 'watch') &&
    values['binding-id']
  ) {
    const binding = await store.get(values['binding-id']);
    if (!binding) throw Error('Vínculo no disponible.');
    const pairs = join(store.directory, 'pairs');
    if (command === 'pair') {
      if (!values.origin || !values.file)
        throw Error('Indica --origin y un archivo privado de emparejamiento.');
      const api = new StudioApi(values.origin);
      const intent = z
        .object({ token: z.string(), projectId: z.uuid() })
        .parse(await privateJson(values.file));
      await pairBinding(store, binding, api, intent.token, intent.projectId);
      printBinding(binding);
      return;
    }
    const project = z.uuid().parse(values['project-id']),
      pair = PairedSchema.parse(
        await privateJson(join(pairs, project + '-' + binding.id + '.json'))
      );
    if (pair.projectId !== project) throw Error('Proyecto no válido.');
    return deliver(store, binding, pair, command === 'watch', values['request-id']);
  }
  if (extra.length === 0 && command === 'bind' && provider === 'codex' && values['session-file']) {
    printBinding(await bindCodexSessionFile(store, values['session-file']));
    return;
  }
  const claude = new ClaudeTransport({ store });
  if (extra.length === 0 && command === 'bind' && provider === 'claude') {
    const session = await claude.bindManagedSession(
      'Abre esta conversación gestionada por el companion local de Video Wizard. Responde solo «Sesión vinculada». No uses herramientas ni modifiques proyectos.'
    );
    if (!session.binding || session.status !== 'sent') {
      console.error(session.notice ?? 'Claude Code no confirmó la nueva sesión.');
      process.exitCode = 1;
      return;
    }
    printBinding(session.binding);
    if (session.notice) console.error(session.notice);
    return;
  }
  if (command === 'status' && !provider && values['binding-id']) {
    const binding = await store.get(values['binding-id']);
    if (!binding) throw new Error('Binding not found');
    const transport =
      binding.provider === 'claude' ? claude : new CodexTransport({ workspace: store.workspace });
    const capabilities = await transport.probe(binding);
    console.log(JSON.stringify(capabilities));
    if (!capabilities.canSendToBoundSession) process.exitCode = 1;
    return;
  }
  console.error(usage);
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    if (
      error instanceof Error &&
      /^Studio rechazó la operación \(HTTP \d+\)\.$/.test(error.message)
    )
      console.error(error.message);
    console.error(
      'El companion no pudo completar el comando. Comprueba el vínculo y los permisos locales.'
    );
    process.exitCode = 1;
  });
}
