import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { beforeAll, expect, test } from 'vitest';
import { analyze as analyzeWith, at, flatImage } from './fixtures';
import { createServer } from './server';

let client: Client;
const analyze = (path: string) => analyzeWith(client, path);

beforeAll(async () => {
  await flatImage(64, 32, [37, 99, 235]).png().toFile(at('small.png'));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverSide);
  client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(clientSide);
});

test('lists one read-only tool that carries the no-grading rule', async () => {
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(['scopes_analyze_image']);
  expect(tools[0].description).toContain('Do not grade');
  expect(tools[0].inputSchema.required).toEqual(['path']);
  expect(tools[0].annotations?.readOnlyHint).toBe(true);
});

test('returns readings for an image file', async () => {
  const { isError, text } = await analyze(at('small.png'));
  expect(isError).toBe(false);
  const readings = JSON.parse(text);
  expect(readings.v).toBe(1);
  expect(readings.frame).toEqual({ url: null, title: null, source: [64, 32], scroll: null, ageMs: null, analyzed: [64, 32] });
  expect([readings.rgb.r.p50, readings.rgb.g.p50, readings.rgb.b.p50]).toEqual([15, 39, 92]);
  expect(readings.vectorscope.peaks).toEqual([{ hueDeg: 334, sat: 66, share: 1 }]);
});

test('a missing file is a tool error, and the server keeps serving', async () => {
  expect(await analyze(at('nope.png'))).toEqual({ isError: true, text: `No file at ${at('nope.png')}` });
  expect((await analyze(at('small.png'))).isError).toBe(false);
});

test('a directory is a tool error', async () => {
  expect(await analyze(at())).toEqual({ isError: true, text: `Not a file: ${at()}` });
});

test('an error for a very long path still fits the 2 KB budget', async () => {
  const { isError, text } = await analyze(`/${'x'.repeat(5000)}.png`);
  expect(isError).toBe(true);
  expect(text).toMatch(/^No file at \/xxx/);
  expect(text.length).toBeLessThanOrEqual(2048);
});
