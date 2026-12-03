import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import {
  CreativeMessageSchema,
  LibraryRefSchema,
  ProjectCommandSchema,
  SourceFilesSchema,
} from '@workspace/video-project';
import {
  getRequestContext,
  replyCreativeChat,
  runAction,
  stageCreativeProposal,
  uploadStagedCreativeAsset,
} from './action-client';
import { BindingStore } from './binding-store';

async function toolResult(action: () => Promise<unknown>) {
  try {
    const data = await action();
    return { content: [{ type: 'text' as const, text: JSON.stringify(data ?? null) }] };
  } catch {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: 'Studio could not complete this operation. Check the request is active, matches the tool, and that the proposal is valid.',
        },
      ],
    };
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      'config-dir': { type: 'string' },
      'request-id': { type: 'string' },
    },
  });
  const requestId = z.uuid().safeParse(values['request-id']);
  if (!requestId.success) throw Error('Provide a Studio request UUID with --request-id.');

  const store = await BindingStore.open({
    workspace: fileURLToPath(new URL('../../../', import.meta.url)),
    dataDir: values['config-dir'],
  });

  serveStdio(() => {
    const server = new McpServer({ name: 'video-wizard', version: '0.1.0' });
    const scope = [store.directory, requestId.data] as const;
    const noArguments = z.strictObject({});
    const commands = z.array(ProjectCommandSchema).min(1).max(100);

    server.registerTool(
      'studio_read_project',
      {
        description:
          'Read the current Studio project to find scene, layer, asset and template references.',
        inputSchema: noArguments,
        annotations: { readOnlyHint: true },
      },
      () => toolResult(() => runAction(...scope, 'read'))
    );
    server.registerTool(
      'studio_read_source_ranges',
      {
        description: 'Read source ranges for the configured Studio Shorts request.',
        inputSchema: noArguments,
        annotations: { readOnlyHint: true },
      },
      () => toolResult(() => runAction(...scope, 'source'))
    );
    server.registerTool(
      'studio_get_request_context',
      {
        description:
          'Read the dispatched creative brief, selected element, pinned revision and renderer for the active request.',
        inputSchema: noArguments,
        annotations: { readOnlyHint: true },
      },
      () => toolResult(() => getRequestContext(...scope))
    );
    server.registerTool(
      'studio_stage_storyboard',
      {
        description:
          'Stage a storyboard for review in Studio. Turn an agreed idea or script into scenes and narration, or propose edits to layers, captions and template references. Requires a storyboard request.',
        inputSchema: z.strictObject({ commands }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      (input) => toolResult(() => stageCreativeProposal(...scope, { ...input, kind: 'storyboard' }))
    );
    server.registerTool(
      'studio_stage_component',
      {
        description:
          'Stage a reusable component and its placement for review in Studio. Supply TS/TSX source and a manifest compatible with the pinned renderer. Use previous to revise an existing library component. Requires a component request.',
        inputSchema: z.strictObject({
          commands,
          name: z.string().trim().min(1).max(128).optional(),
          previous: LibraryRefSchema.optional(),
          manifest: z.record(z.string(), z.json()),
          files: SourceFilesSchema,
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      (input) => toolResult(() => stageCreativeProposal(...scope, { ...input, kind: 'component' }))
    );

    server.registerTool(
      'studio_read_creative_chat',
      {
        description:
          'Read the shared Video Wizard creative chat. Requires an active request from the creative chat handoff.',
        inputSchema: noArguments,
        annotations: { readOnlyHint: true },
      },
      () => toolResult(() => runAction(...scope, 'creative-history'))
    );
    server.registerTool(
      'studio_reply_creative_chat',
      {
        description:
          'Return a reply or script to the shared creative chat before completing the request. Reuse the same UUID on retry.',
        inputSchema: CreativeMessageSchema,
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      },
      (input) => toolResult(() => replyCreativeChat(...scope, input))
    );
    server.registerTool(
      'studio_upload_creative_asset',
      {
        description:
          'Upload an image, audio or video from the companion creative-uploads/<request-id>/ directory. Pass the filename only. Requires an active creative handoff.',
        inputSchema: z.strictObject({ filename: z.string().min(1).max(255) }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      ({ filename }) => toolResult(() => uploadStagedCreativeAsset(...scope, filename))
    );

    return server;
  });
}

main().catch(() => {
  console.error(
    'Cannot start Video Wizard MCP. Pass --request-id with a Studio request UUID and check the companion configuration.'
  );
  process.exitCode = 1;
});
