import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, it } from 'vitest';
import { savePrivate } from './private-files';
import type { Grant } from './request-dispatcher';

it('reads and stages proposals under the configured request grant over stdio', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'video-wizard-mcp-'));
  const requestId = randomUUID();
  const projectId = randomUUID();
  const baseRevision = randomUUID();
  const token = 'vw_attempt_' + 'a'.repeat(43);
  const projectPath = '/api/studio/projects/' + projectId;
  const rangesPath = projectPath + '/requests/' + requestId + '/ranges';
  const creativePath = projectPath + '/requests/' + requestId + '/creative';
  const seen: string[] = [];
  const creativeReplies: unknown[] = [];
  const proposals: unknown[] = [];
  let expired = false;
  const http = createServer((request, response) => {
    seen.push(request.method + ' ' + request.url);
    if (expired || request.headers.authorization !== 'Bearer ' + token) {
      response.writeHead(401).end(token);
      return;
    }
    if (request.method === 'POST' && request.url === creativePath) {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('end', () => {
        creativeReplies.push(JSON.parse(body));
        response.writeHead(201).end(JSON.stringify({ success: true, data: { received: true } }));
      });
      return;
    }
    if (request.method === 'POST' && request.url === creativePath + '/assets') {
      request.resume();
      response.writeHead(201).end(JSON.stringify({ success: true, data: { assetId: 'fixture' } }));
      return;
    }
    if (request.method === 'POST' && request.url === projectPath + '/proposals') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('end', () => {
        proposals.push(JSON.parse(body));
        response.writeHead(201, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ success: true, data: { proposalId: 'draft' } }));
      });
      return;
    }
    const data =
      request.url === rangesPath
        ? { ranges: [] }
        : request.url === creativePath
          ? [{ prompt: 'A new video', reply: 'Draft a hook.' }]
          : { id: projectId };
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ success: true, data }));
  }).listen(0, '127.0.0.1');
  const client = new Client({ name: 'companion-test', version: '1.0.0' });
  try {
    await once(http, 'listening');
    const address = http.address();
    if (!address || typeof address === 'string') throw Error('Missing Studio port');
    const grant: Grant = {
      attemptId: randomUUID(),
      token,
      instruction: '',
      request: {
        id: requestId,
        projectId,
        baseRevision,
        provider: 'codex',
        bindingId: randomUUID(),
        engine: 'remotion',
        selection: { sceneId: null, captionId: null, layerId: null, timeMs: 0 },
        kind: 'shorts',
        message: '',
        status: 'running',
        idempotencyKey: randomUUID(),
      },
    };
    const saveGrant = () =>
      savePrivate(join(directory, 'attempts'), requestId + '.json', {
        origin: 'http://localhost:' + address.port,
        grant,
      });
    await saveGrant();
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          '--import',
          'tsx',
          fileURLToPath(new URL('./mcp.ts', import.meta.url)),
          '--config-dir',
          directory,
          '--request-id',
          requestId,
        ],
      })
    );
    const { tools } = await client.listTools();
    expect(tools.map((tool) => [tool.name, tool.annotations?.readOnlyHint])).toEqual([
      ['studio_read_project', true],
      ['studio_read_source_ranges', true],
      ['studio_get_request_context', true],
      ['studio_stage_storyboard', false],
      ['studio_stage_component', false],
      ['studio_read_creative_chat', true],
      ['studio_reply_creative_chat', false],
      ['studio_upload_creative_asset', false],
    ]);
    const project = await client.callTool({ name: 'studio_read_project' });
    expect(project.content).toEqual([{ type: 'text', text: JSON.stringify({ id: projectId }) }]);
    const ranges = await client.callTool({ name: 'studio_read_source_ranges' });
    expect(ranges.content).toEqual([{ type: 'text', text: '{"ranges":[]}' }]);
    const override = await client.callTool({
      name: 'studio_read_project',
      arguments: { requestId: randomUUID() },
    });
    expect(override.isError).toBe(true);
    expect(seen).toEqual(['GET ' + projectPath, 'GET ' + rangesPath]);
    const commands = [
      { type: 'set-narration', sceneId: 'opening', text: 'Start with a question.' },
    ];
    const context = await client.callTool({ name: 'studio_get_request_context' });
    const brief = context.content?.[0];
    expect(brief?.type).toBe('text');
    expect(brief?.type === 'text' && JSON.parse(brief.text)).toEqual({
      requestId,
      projectId,
      baseRevision,
      engine: 'remotion',
      kind: 'shorts',
      message: '',
      selection: grant.request.selection,
    });
    const stage = () =>
      client.callTool({ name: 'studio_stage_storyboard', arguments: { commands } });
    expect((await stage()).isError).toBe(true);
    expect(proposals).toEqual([]);

    grant.request.kind = 'storyboard';
    await saveGrant();
    expect((await stage()).content).toEqual([{ type: 'text', text: '{"proposalId":"draft"}' }]);
    expect(proposals).toEqual([
      { kind: 'storyboard', requestId, baseRevision, engine: 'remotion', commands },
    ]);

    grant.request.kind = 'component';
    await saveGrant();
    const component = {
      manifest: { id: 'title-card' },
      files: { 'index.tsx': 'export default function Title() { return null }' },
      commands,
    };
    const result = await client.callTool({ name: 'studio_stage_component', arguments: component });
    expect(result.content).toEqual([{ type: 'text', text: '{"proposalId":"draft"}' }]);
    expect(proposals[1]).toEqual({
      ...component,
      kind: 'component',
      requestId,
      baseRevision,
      engine: 'remotion',
    });
    const invalid = await client.callTool({
      name: 'studio_stage_component',
      arguments: { ...component, baseRevision: randomUUID() },
    });
    expect(invalid.isError).toBe(true);
    expect(proposals).toHaveLength(2);
    grant.request.creative = true;
    await saveGrant();
    const reply = { id: randomUUID(), message: 'Here is a revised hook.' };
    const history = await client.callTool({ name: 'studio_read_creative_chat' });
    expect(history.content).toEqual([
      { type: 'text', text: '[{"prompt":"A new video","reply":"Draft a hook."}]' },
    ]);
    expect(
      (await client.callTool({ name: 'studio_reply_creative_chat', arguments: reply })).isError
    ).not.toBe(true);
    expect(creativeReplies).toEqual([reply]);

    const folder = join(directory, 'creative-uploads', requestId);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'cover.png'), Buffer.from([1, 2, 3]));
    await symlink(join(folder, 'cover.png'), join(folder, 'link.png'));
    const upload = (filename: string) =>
      client.callTool({
        name: 'studio_upload_creative_asset',
        arguments: { filename },
      });
    expect((await upload('cover.png')).isError).not.toBe(true);
    expect((await upload('link.png')).isError).toBe(true);
    expect((await upload('../cover.png')).isError).toBe(true);
    expect(seen.filter((entry) => entry === 'POST ' + creativePath + '/assets')).toHaveLength(1);
    expired = true;
    expect((await client.callTool({ name: 'studio_read_creative_chat' })).isError).toBe(true);
    expect((await client.callTool({ name: 'studio_get_request_context' })).isError).toBe(true);
    const denied = await client.callTool({ name: 'studio_read_project' });
    expect(denied.isError).toBe(true);
    expect(JSON.stringify(denied)).not.toContain(token);
  } finally {
    await client.close();
    await new Promise<void>((resolve) => http.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
}, 15_000);
