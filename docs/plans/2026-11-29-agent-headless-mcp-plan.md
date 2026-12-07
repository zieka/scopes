# Headless Scopes MCP Server (Phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An agent with no browser calls `scopes_analyze_image` on an image file and gets the same scope readings the panel copies.

**Architecture:** A new `mcp/` package beside `site/`. `sharp` decodes the file into the panel's analysis shape: sRGB RGBA, at most 480 wide. The existing `computeReadings` in `src/lib/scopes/`, imported by relative path, does all the scope math. An MCP (Model Context Protocol) stdio server exposes it as one tool, bundled to one JS file that runs under plain Node.

**Tech Stack:** TypeScript, `@modelcontextprotocol/server` 2.4 (SDK v2), `sharp` 0.35, `zod` 4, Vitest, bun (install, build, scripts), Node 20.9 or newer (runtime).

**Spec:** `docs/plans/2026-11-29-agent-access-design.md`, phase 2 only. The WebSocket, the panel toggle, `scopes_status` / `scopes_read` / `scopes_set` / `scopes_capture`, `detail`, and `render` belong to phase 3.

## Global Constraints

- No field grades. The tool description carries the rule "Do not grade". (O4)
- Tool result text is at most 2048 characters. (O1)
- One instrument: readings come only from `computeReadings`. `mcp/` holds no scope math. (O2)
- No extension behavior change. The only edit under `src/` is the `ageMs` type in Task 2. Manifest untouched. (A4)
- `mcp/` is its own package like `site/`: own `package.json`, `bun.lock`, `node_modules`. Not a workspace.
- The built server runs under Node 20.9 or newer with no bun at runtime.
- stdout carries protocol messages only. No `console.log` in `mcp/src`; diagnostics go to stderr.
- The server reads the given path and nothing else: no network, no writes. (A3)
- No publish, no push.
- bun only: `bun add`, `bun run`. Commit `mcp/bun.lock`.
- Comments: why, not what; inline; doc blocks at most 2 lines, exported API only.
- Commits: conventional (`feat(mcp): ...`). No session ids.

## Found while planning

All measured in a throwaway prototype against the real core: the 17 tests below passing, `tsc` clean, bundle run under Node 22.

- **SDK v2.** `@modelcontextprotocol/sdk` (v1, 1.32.2) is replaced by `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.4.0, the stable line for MCP spec 2026-07-28. Imports and `registerTool` differ from v1; Tasks 2 and 3 give the exact forms.
- **Resize ringing.** sharp's default kernel (`lanczos3`) turned hard stripes of 60 and 200 into levels 46 to 214. That would report clipping the source does not have. `linear` gave 60 to 191.
- **Transparency.** A fully transparent pixel decodes as its hidden RGB, `(255, 0, 0, 0)`, unless flattened.
- **Color profiles.** sharp converts an embedded profile to sRGB by default: a Display P3 file storing `(234, 51, 34)` reads `(255, 0, 0)`.
- **Types.** The core files also hold canvas draw code, so `mcp/tsconfig.json` needs the `DOM` lib to type-check. Nothing uses the DOM at runtime.
- **Server version.** `McpServer` with no `version` makes the client reject `initialize`.
- **Stray stdout.** The v2 client silently skips non-protocol stdout lines, so a client test cannot catch them. Task 3 checks stdout directly.
- **Cost.** 1920x1080 PNG: 18 ms. 1280x20000 full-page PNG: 110 ms, analyzed at 480x7500. A 480x270 noise image returns 1373 characters.

## Calls this plan makes

The spec is silent on each. Task 3 records them in the spec.

| Call | Why | Cost if wrong |
|---|---|---|
| `frame.ageMs` is `null` for a file; `FrameMeta.ageMs` becomes `number \| null` | A file has no capture time. A changing number would break snapshot diffs in CI. | One type line to revert |
| Transparent areas read as white | A browser's default page background | Assets meant for dark pages read too bright |
| Downsample with the `linear` kernel | Cannot produce a level outside the source range | Softer than the panel's canvas scaling; difference unmeasured |
| EXIF orientation is applied | Waveform bands run left to right as displayed | None known |
| Result is text JSON only, no `structuredContent` | Every MCP client reads text | Phase 3 adds it for all tools at once |
| Package is `private: true`, named `scopes-mcp`, not published | Publishing is the owner's call. Name availability on npm is unchecked. | Rename before publish |
| No CLI mode | The spec meets O6 through MCP | CI with no agent needs an MCP client |

## Review Focus

1. Transparent PNG (logos, exported assets): reads as white, never as the color hidden under alpha 0. Test in Task 1.
2. Wide-gamut file (macOS screenshots carry the display profile): converted to sRGB, so sRGB red reads R 255, G 0. Test in Task 1.
3. Hard edges under downsampling (text, borders): no level outside the source range, so no false clipping. Test in Task 1.
4. Bad path (missing, relative, not an image, a directory): a tool error naming the absolute path; the server keeps serving. Tests in Tasks 1 and 2.
5. Runs as shipped: the Node bundle serves over stdio, writes nothing stray to stdout, and exits when the client leaves. Tests in Task 3.

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `mcp/package.json`, `mcp/tsconfig.json`, `mcp/vitest.config.ts`, `mcp/bun.lock` | create | Package, type-check, test discovery |
| `mcp/src/analyze.ts` | create | Image file to `ScopeImage` to readings |
| `mcp/src/server.ts` | create | `McpServer` with the one tool and its description |
| `mcp/src/index.ts` | create | stdio entry point |
| `mcp/src/fixtures.ts` | create | Test-only image builders |
| `mcp/src/analyze.test.ts`, `server.test.ts`, `stdio.test.ts` | create | Tests |
| `tsconfig.json`, `.gitignore` | modify | Keep `mcp/` out of the extension's type-check and git |
| `src/lib/scopes/readings.ts` | modify | `FrameMeta.ageMs: number \| null` |
| `README.md`, `docs/plans/2026-11-29-agent-access-design.md` | modify | Usage, recorded calls |

---

### Task 1: `mcp/` package and `loadImage`

**Files:**
- Create: `mcp/package.json`, `mcp/bun.lock` (generated), `mcp/tsconfig.json`, `mcp/vitest.config.ts`, `mcp/src/analyze.ts`, `mcp/src/fixtures.ts`, `mcp/src/analyze.test.ts`
- Modify: `tsconfig.json:3`, `.gitignore:17-20`

**Interfaces:**
- Consumes: `ScopeImage` from `../../src/lib/scopes/image`
- Produces:

```ts
// analyze.ts
export const MAX_WIDTH = 480; // the panel's analysis width (startAnalysisLoop maxWidth)
export interface LoadedImage { image: ScopeImage; source: [number, number] } // source: displayed size before downsampling
/** Decodes an image file into the panel's analysis shape. Rejects with a message fit to show an agent. */
export function loadImage(path: string): Promise<LoadedImage>;

// fixtures.ts (test-only)
export function tempDir(): Promise<string>; // fresh directory under os.tmpdir()
export function flatImage(width: number, height: number, rgb: [number, number, number], alpha?: number): Sharp; // 3 channels; 4 when alpha (0-1) is given
export function paintedPng(file: string, width: number, height: number, paint: (x: number, y: number) => [number, number, number]): Promise<void>; // RGB PNG
```

Rules for `loadImage`:

1. `file = resolve(path)`. If `stat(file)` fails, throw `Error("No file at <file>")`.
2. Any later failure throws `Error("Not a readable image: <file> (<cause message>)")`.
3. Displayed size `[sw, sh]` is `(await sharp(file).metadata()).autoOrient`, which has EXIF orientation applied.
4. Target size as the panel computes it (`src/lib/capture/tab-capture.ts:113-115`): `scale = Math.min(1, MAX_WIDTH / sw)`, `w = Math.max(1, Math.round(sw * scale))`, `h = Math.max(1, Math.round(sh * scale))`.
5. Pipeline: `sharp(file).autoOrient().flatten({ background: '#ffffff' })`; only when `scale < 1`, `.resize(w, h, { fit: 'fill', kernel: 'linear' })`; then `.toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })`.
6. `image.data` is a `Uint8ClampedArray` view over the returned buffer; `width` and `height` come from `info`.

sharp defaults this relies on: embedded profile converted to sRGB, first frame of an animation, 16-bit reduced to 8-bit, 268-megapixel input limit.

Added after review: `sharp.cache(false)` at module scope. libvips caches decodes by filename, so a running server returned the old readings for a WebP rewritten at the same path. Test: `a file overwritten at the same path is read fresh`.

Revised with the review minors. `loadImage` now reads the file itself and gives sharp the bytes, which changes rules 1 and 2:

- `stat` or read fails: `No file at <file>` (missing), `No permission to read <file>`, or `Cannot read <file> (<code>)`.
- Not a regular file (directory, pipe, device): `Not a file: <file>`.
- Decode fails: `Not a readable image: <file> (<reason>)`, with the reason cut to one line.
- SVG is blocked. `MAX_WIDTH` became `ANALYSIS_MAX_WIDTH` in `src/lib/scopes/image.ts`, shared with the panel.

- [ ] **Step 1: Scaffold the package**

`mcp/package.json`:

```json
{
  "name": "scopes-mcp",
  "description": "MCP server that reads image files with Scopes: histogram, waveform, and vectorscope as compact JSON.",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "engines": { "node": ">=20.9" },
  "scripts": {
    "check": "tsc --noEmit",
    "test": "vitest run"
  }
}
```

Then, in `mcp/`:

```bash
bun add @modelcontextprotocol/server@^2.4.0 sharp@^0.35.6 zod@^4.6.7
bun add -d @modelcontextprotocol/client@^2.4.0 vitest@^5.1.2 typescript@^5.9.3 @types/node@^22
```

`mcp/tsconfig.json`:

```jsonc
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    // NOTE: DOM is for type-checking only. The core files imported from ../src also hold canvas draw code.
    "lib": ["ESNext", "DOM"],
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src"]
}
```

`mcp/vitest.config.ts`: same content as the root `vitest.config.ts`.

Root: add `"mcp"` to `exclude` in `tsconfig.json`. Add to `.gitignore` after the site block:

```
# mcp workspace
mcp/node_modules
mcp/dist
```

- [ ] **Step 2: Write `fixtures.ts` and the failing tests** in `analyze.test.ts`

Import sharp's type as `import sharp, { type Sharp } from 'sharp'`; `sharp.Sharp` does not resolve under this tsconfig.

```ts
let dir: string;
const at = (name: string) => join(dir, name);
const firstPixel = (data: Uint8ClampedArray) => [...data.subarray(0, 4)];
beforeAll(async () => {
  dir = await tempDir();
});

test('small image loads at its own size as RGBA', async () => {
  await flatImage(64, 32, [37, 99, 235]).png().toFile(at('small.png'));
  const { image, source } = await loadImage(at('small.png'));
  expect(source).toEqual([64, 32]);
  expect([image.width, image.height]).toEqual([64, 32]);
  expect(image.data).toBeInstanceOf(Uint8ClampedArray);
  expect(image.data).toHaveLength(64 * 32 * 4);
  expect(firstPixel(image.data)).toEqual([37, 99, 235, 255]);
});

test('wide image is downsampled to 480 wide, height rounded as the panel does', async () => {
  await flatImage(1000, 333, [9, 9, 9]).png().toFile(at('wide.png'));
  const { image, source } = await loadImage(at('wide.png'));
  expect(source).toEqual([1000, 333]);
  expect([image.width, image.height]).toEqual([480, 160]);
});

test('transparent pixels read as white, not as the color hidden under them', async () => {
  await flatImage(8, 8, [255, 0, 0], 0).png().toFile(at('clear.png'));
  expect(firstPixel((await loadImage(at('clear.png'))).image.data)).toEqual([255, 255, 255, 255]);
});

test('wide-gamut file is converted to sRGB', async () => {
  // A Display P3 file stores sRGB red as about (234, 51, 34).
  await flatImage(8, 8, [255, 0, 0]).withIccProfile('p3').png().toFile(at('p3.png'));
  expect((await sharp(at('p3.png')).metadata()).hasProfile).toBe(true);
  const [r, g, b] = firstPixel((await loadImage(at('p3.png'))).image.data);
  expect(r).toBeGreaterThanOrEqual(253);
  expect(g).toBeLessThanOrEqual(2);
  expect(b).toBeLessThanOrEqual(2);
});

test('downsampling adds no level outside the source range', async () => {
  await paintedPng(at('stripes.png'), 1920, 40, (x) => {
    const v = Math.floor(x / 7) % 2 ? 200 : 60;
    return [v, v, v];
  });
  const { image } = await loadImage(at('stripes.png'));
  let min = 255;
  let max = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    min = Math.min(min, image.data[i]);
    max = Math.max(max, image.data[i]);
  }
  expect(image.width).toBe(480);
  expect(min).toBeGreaterThanOrEqual(60);
  expect(max).toBeLessThanOrEqual(200);
});

test('EXIF-rotated photo loads upright', async () => {
  await flatImage(40, 20, [10, 20, 30]).withMetadata({ orientation: 6 }).jpeg().toFile(at('rotated.jpg'));
  const { image, source } = await loadImage(at('rotated.jpg'));
  expect(source).toEqual([20, 40]);
  expect([image.width, image.height]).toEqual([20, 40]);
});

test('grayscale and 16-bit files load as 8-bit RGBA', async () => {
  await flatImage(8, 8, [128, 128, 128]).toColourspace('b-w').png().toFile(at('gray.png'));
  await flatImage(8, 8, [255, 255, 255]).toColourspace('rgb16').png().toFile(at('deep.png'));
  expect((await sharp(at('gray.png')).metadata()).channels).toBe(1);
  expect((await sharp(at('deep.png')).metadata()).depth).toBe('ushort');
  expect(firstPixel((await loadImage(at('gray.png'))).image.data)).toEqual([128, 128, 128, 255]);
  const deep = (await loadImage(at('deep.png'))).image;
  expect(deep.data).toHaveLength(8 * 8 * 4);
  expect(firstPixel(deep.data)).toEqual([255, 255, 255, 255]);
});

test('missing file: the error names the absolute path', async () => {
  await expect(loadImage(at('nope.png'))).rejects.toThrow(`No file at ${at('nope.png')}`);
});

test('relative path resolves against the working directory', async () => {
  await expect(loadImage('nope.png')).rejects.toThrow(`No file at ${resolve('nope.png')}`);
});

test('a file that is not an image: the error says so', async () => {
  await writeFile(at('notes.txt'), 'hello');
  await expect(loadImage(at('notes.txt'))).rejects.toThrow(/^Not a readable image: .*notes\.txt \(/);
});
```

- [ ] **Step 3: Run to verify failure**

Run in `mcp/`: `bun run test`
Expected: FAIL, cannot resolve `./analyze`.

- [ ] **Step 4: Implement `loadImage`** per Rules.

- [ ] **Step 5: Verify**

Run in `mcp/`: `bun run test && bun run check`
Expected: 10 tests pass; `tsc` prints nothing.

Run at the root: `bun run test && bun run check`
Expected: 26 tests pass; svelte-check reports 0 errors. The extension does not see `mcp/`.

- [ ] **Step 6: Commit**

```bash
git add mcp tsconfig.json .gitignore
git commit -m "feat(mcp): load an image file into the panel's analysis shape"
```

---

### Task 2: `scopes_analyze_image` tool

**Files:**
- Create: `mcp/src/server.ts`, `mcp/src/server.test.ts`
- Modify: `mcp/src/analyze.ts`, `src/lib/scopes/readings.ts:52-59`

**Interfaces:**
- Consumes: `loadImage`, `computeReadings`, `ScopeReadings`, `flatImage`, `paintedPng`, `tempDir`
- Produces:

```ts
// src/lib/scopes/readings.ts: FrameMeta
ageMs: number | null; // null for an image file, which has no capture time

// analyze.ts
/** Readings for an image file. Page fields and age are null: a file has no page and no capture time. */
export function analyzeImage(path: string): Promise<ScopeReadings>;

// server.ts
export function createServer(): McpServer; // name 'scopes', version from mcp/package.json
```

`analyzeImage` passes `{ url: null, title: null, source, scroll: null, ageMs: null }` to `computeReadings`.

SDK v2 forms:

```ts
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };

server.registerTool(
  'scopes_analyze_image',
  {
    title: 'Analyze image with scopes',
    description: DESCRIPTION,
    inputSchema: z.object({ path: z.string().describe(PATH_HELP) }),
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ path }) => { /* below */ },
);
```

- Success: `{ content: [{ type: 'text', text: JSON.stringify(readings) }] }`, compact.
- Any thrown error: `{ content: [{ type: 'text', text: error.message }], isError: true }`. The handler never throws.

Exact copy. `PATH_HELP`:

```
Path to the image file. Absolute, or relative to the directory the server was started in.
```

`DESCRIPTION`:

```
Reads an image file and returns its scopes (histogram, waveform, vectorscope) as compact JSON, under 2 KB. Works on PNG, JPEG, WebP, AVIF, GIF and TIFF; no browser needed.

Reading guide:
- Levels run 0-100, percent of full scale. p1 to p99 are percentiles. clipLow and clipHigh are the share of pixels at exactly 0 and 100.
- luma.bins16: share of pixels in 16 equal level ranges, dark to bright.
- waveform.bands: luma p5, p50, p95 for up to 16 vertical strips, left to right.
- vectorscope.neutral: share of pixels with almost no color. hue12: share of the colored pixels in 12 sectors of 30 degrees. peaks: dominant hues, with share of the whole frame.
- Hue is degrees on the CbCr plane, not HSL hue. vectorscope.targets gives the angle of each primary. sat is percent of the scope's outer ring; pure primaries reach 100-119.
- frame.source is the file's pixel size; frame.analyzed is the size measured, at most 480 wide. Transparent areas are read as white.

Report the readings and what they suggest. Do not grade the image: no scores, no pass or fail. The developer makes the call.
```

- [ ] **Step 1: Write the failing tests** in `server.test.ts`

```ts
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';

let dir: string;
let client: Client;
const at = (name: string) => join(dir, name);

async function analyze(path: string): Promise<{ isError: boolean; text: string }> {
  const result = await client.callTool({ name: 'scopes_analyze_image', arguments: { path } });
  const [first] = result.content as Array<{ type: string; text: string }>;
  return { isError: result.isError === true, text: first.text };
}

beforeAll(async () => {
  dir = await tempDir();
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

test('a busy image fits the 2 KB budget', async () => {
  let seed = 12345;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  };
  await paintedPng(at('noise.png'), 480, 270, () => [next(), next(), next()]);
  const { isError, text } = await analyze(at('noise.png'));
  expect(isError).toBe(false);
  expect(text.length).toBeLessThanOrEqual(2048);
});

test('a missing file is a tool error, and the server keeps serving', async () => {
  expect(await analyze(at('nope.png'))).toEqual({ isError: true, text: `No file at ${at('nope.png')}` });
  expect((await analyze(at('small.png'))).isError).toBe(false);
});

test('a directory is a tool error', async () => {
  const { isError, text } = await analyze(dir);
  expect(isError).toBe(true);
  expect(text).toMatch(/^Not a readable image: /);
});
```

- [ ] **Step 2: Run to verify failure**

Run in `mcp/`: `bun run test`
Expected: FAIL, cannot resolve `./server`.

- [ ] **Step 3: Implement**

- Widen `FrameMeta.ageMs` and extend its doc comment, keeping it to 2 lines.
- `analyzeImage` in `analyze.ts`; `createServer` in `server.ts`.

- [ ] **Step 4: Verify**

Run in `mcp/`: `bun run test && bun run check`
Expected: 15 tests pass; `tsc` prints nothing.

Run at the root: `bun run test && bun run check`
Expected: 26 tests pass; 0 errors. The panel still passes a number for `ageMs`.

- [ ] **Step 5: Commit**

```bash
git add mcp src/lib/scopes/readings.ts
git commit -m "feat(mcp): scopes_analyze_image tool"
```

---

### Task 3: stdio server, Node bundle, docs

**Files:**
- Create: `mcp/src/index.ts`, `mcp/src/stdio.test.ts`
- Modify: `mcp/package.json`, `README.md:32-37,78-89`, `docs/plans/2026-11-29-agent-access-design.md:68-73,94-102,133-143`

**Interfaces:**
- Consumes: `createServer`, `flatImage`, `tempDir`
- Produces: `mcp/dist/index.js`, a Node ESM bundle with the core inlined and packages external

- [ ] **Step 1: Write the failing tests** in `stdio.test.ts`

```ts
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import pkg from '../package.json' with { type: 'json' };

const bundle = fileURLToPath(new URL('../dist/index.js', import.meta.url));

test('the built server answers over stdio under Node', async () => {
  const file = join(await tempDir(), 'small.png');
  await flatImage(64, 32, [37, 99, 235]).png().toFile(file);
  const client = new Client({ name: 'stdio-test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: 'node', args: [bundle] }));
  expect(client.getServerVersion()).toMatchObject({ name: 'scopes', version: pkg.version });
  const result = await client.callTool({ name: 'scopes_analyze_image', arguments: { path: file } });
  const [first] = result.content as Array<{ type: string; text: string }>;
  expect(JSON.parse(first.text).v).toBe(1);
  await client.close();
});

test('the built server writes nothing to stdout unasked, and exits when stdin closes', async () => {
  const child = spawn('node', [bundle]);
  let stdout = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stdin.end();
  const code = await new Promise((done) => child.on('close', done));
  expect(stdout).toBe('');
  expect(code).toBe(0);
});
```

Revised after review: the second test now sends `initialize` and two tool calls over raw stdin, and checks that every stdout line is JSON-RPC. The first version sent nothing, so a log line inside the handler passed it.

Revised with the review minors: `serveStdio` gets an `onerror` that writes to stderr, with a third test. The SDK drops a line that is not JSON without reporting it, so the test sends JSON that is not JSON-RPC. Tool errors are clipped to 2048 characters.

- [ ] **Step 2: Run to verify failure**

Run in `mcp/`: `bun run test`
Expected: 2 fail. The first with `SdkError: Connection closed`, the second with `expected 1 to be +0`. There is no `dist/index.js` yet.

- [ ] **Step 3: Entry point and build**

`mcp/src/index.ts`, whole file:

```ts
#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server';

serveStdio(createServer);
```

`mcp/package.json`: add

```json
"bin": { "scopes-mcp": "dist/index.js" },
"files": ["dist"],
```

and set scripts:

```json
"build": "bun build src/index.ts --target=node --packages external --outfile dist/index.js",
"test": "bun run build && vitest run"
```

- [ ] **Step 4: Verify**

Run in `mcp/`: `bun run test && bun run check`
Expected: build writes `dist/index.js` (about 13 KB, first line `#!/usr/bin/env node`); 17 tests pass; `tsc` prints nothing.

Run: `grep -rn "console\.log" mcp/src`
Expected: no matches.

- [ ] **Step 5: Docs**

`README.md`, under "Readings for an AI agent", add:

````markdown
### From an image file, no browser

`mcp/` is an MCP (Model Context Protocol) server with one tool,
`scopes_analyze_image`. It reads a PNG, JPEG, WebP, AVIF, GIF, or TIFF and returns
the same readings. Use it on screenshots an agent takes itself, or in CI.

```sh
cd mcp
bun install
bun run build      # writes mcp/dist/index.js
```

Register it with your agent. For Claude Code:

```sh
claude mcp add scopes -- node /absolute/path/to/scopes/mcp/dist/index.js
```

Needs Node 20.9 or newer. A file is converted to sRGB and downsampled to at most
480 px wide; transparent areas are read as white.
````

In the Develop section, after the code block, add this line:

> The MCP server in [`/mcp`](./mcp) is its own package: `cd mcp`, then `bun run test` and `bun run check`.

Spec (`2026-11-29-agent-access-design.md`):

- Section 3, Server: name the packages, `@modelcontextprotocol/server` (SDK v2) and `sharp`.
- Readings notes: `frame.ageMs` is `null` for an image file, with the reason from "Calls this plan makes". For a file, `url`, `title`, `scroll` are `null` and `source` is the file's pixel size.
- New note block "Image files": converted to sRGB; transparent areas read as white; EXIF orientation applied; first frame of an animation; downsampled to at most 480 wide with a linear kernel, never enlarged.
- "Left to the builder": remove the image decode bullet.
- "Unverified", live against screenshot: add that resampling also differs (canvas `drawImage` against a linear kernel).

- [ ] **Step 6: Commit**

```bash
git add mcp README.md docs/plans/2026-11-29-agent-access-design.md
git commit -m "feat(mcp): stdio server bundled for Node"
```

- [ ] **Step 7: Human check** (a person must do this; it edits their agent's configuration)

1. In `mcp/`: `bun install && bun run build`.
2. `claude mcp add scopes -- node "$(pwd)/dist/index.js"`.
3. In a new Claude Code session, ask: "Use scopes_analyze_image on <path to a screenshot> and tell me what the readings suggest." Expect one tool call and an answer that quotes readings (`luma.p50`, `clipHigh`, a hue peak).
4. Read the answer for grading: a score, "too bright", pass or fail. Any of it means the description needs work; record the wording.
5. Ask for a path that does not exist. Expect the agent to relay `No file at ...`.
6. Take a screenshot of a page with a pure `#fff` background and analyze it. Record `luma.p50` and `luma.clipHigh`. Set beside the same page's "Copy readings" result, this measures the live against screenshot difference the spec lists as unverified.
