import { api, expect, test } from './fixtures';
import type { ProjectRecord } from '@workspace/video-project';

test('abre dos fragmentos independientes con el video original y cues recortados', async ({
  studio: page,
}) => {
  const ranges = [
    { startMs: 0, endMs: 400 },
    { startMs: 500, endMs: 950 },
  ];
  const records = await api<ProjectRecord[]>(page, '/api/studio/shorts', 'POST', {
    action: 'create',
    input: {
      assetId: process.env.STUDIO_E2E_ASSET,
      engine: 'remotion',
      canvas: { width: 960, height: 540, fps: 25 },
      ranges,
      sourceCaptions: [
        {
          id: 'origen',
          text: 'Una prueba',
          startMs: 100,
          endMs: 800,
          words: [
            { text: 'Una', startMs: 0, endMs: 250 },
            { text: 'prueba', startMs: 400, endMs: 700 },
          ],
        },
      ],
    },
  });
  expect(records).toHaveLength(2);
  expect(records[0].document.id).not.toBe(records[1].document.id);
  for (const [i, { document: d }] of records.entries()) {
    await page.goto(process.env.STUDIO_E2E_URL + '/designer/' + d.id);
    await expect(page.getByLabel('Título del proyecto')).toHaveValue(d.title);
    const { document } = await api<ProjectRecord>(page, '/api/studio/projects/' + d.id);
    expect(document.durationMs).toBe(ranges[i].endMs - ranges[i].startMs);
    expect(document.scenes[0].layers.find((l) => l.type === 'video')).toMatchObject({
      assetId: process.env.STUDIO_E2E_ASSET,
      sourceInMs: ranges[i].startMs,
    });
    expect(document.scenes[0].layers.find((l) => l.type === 'captions')?.cues[0]).toMatchObject({
      text: i ? 'prueba' : 'Una',
      startMs: i ? 0 : 100,
      endMs: i ? 300 : 400,
    });
  }
});
