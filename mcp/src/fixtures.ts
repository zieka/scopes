import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Client } from '@modelcontextprotocol/client';
import sharp, { type Sharp } from 'sharp';
import { afterAll, beforeAll } from 'vitest';

// Hooks register once per importing test file, so each gets its own temp folder.
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'scopes-mcp-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

/** Path in this test file's temp folder; the folder itself with no name. */
export const at = (name = '') => join(dir, name);

export async function analyze(client: Client, path: string): Promise<{ isError: boolean; text: string }> {
  const result = await client.callTool({ name: 'scopes_analyze_image', arguments: { path } });
  const [first] = result.content as Array<{ type: string; text: string }>;
  return { isError: result.isError === true, text: first.text };
}

export function flatImage(width: number, height: number, rgb: [number, number, number], alpha?: number): Sharp {
  const [r, g, b] = rgb;
  return sharp({
    create: { width, height, channels: alpha === undefined ? 3 : 4, background: { r, g, b, alpha: alpha ?? 1 } },
  });
}

export async function paintedPng(
  file: string,
  width: number,
  height: number,
  paint: (x: number, y: number) => [number, number, number],
): Promise<void> {
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(paint(x, y), (y * width + x) * 3);
  }
  await sharp(data, { raw: { width, height, channels: 3 } }).png().toFile(file);
}
