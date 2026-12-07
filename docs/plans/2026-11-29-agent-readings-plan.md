# Agent Readings (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Copy readings" button in the Scopes panel puts a compact JSON summary of the current frame's scopes on the clipboard.

**Architecture:** Compute functions in `src/lib/scopes/` take a plain `{ data, width, height }` image and are exported. A new `readings.ts` reduces their output to about 1.4 KB of numbers. On click, the panel computes readings from its newest frame, adds page info from the content script, and copies the JSON.

**Tech Stack:** TypeScript, Svelte 5, WXT, Vitest (new), bun.

**Spec:** `docs/plans/2026-11-29-agent-access-design.md`, phase 1 only. `detail: "full"`, `render: true`, the MCP server, and the WebSocket belong to phases 2 and 3.

## Global Constraints

- No field grades: no scores, thresholds, or pass/fail. (O4)
- `JSON.stringify(readings).length <= 2048`. (O1)
- Compute and readings code in `src/lib/scopes/` uses no DOM globals (`document`, `window`, `ImageData`, canvas). Input type is `ScopeImage`. Tests run in Vitest's default `node` environment, which enforces this. (O2, O6)
- No new manifest permissions. (A4)
- Levels: integers 0-100, `Math.round(v / 255 * 100)`. Shares: 0-1, rounded to 3 decimals. Angles: integers 0-359.
- bun only: `bun add -d`, `bun run`. Commit `bun.lock`.
- Comments: why, not what; inline; doc blocks at most 2 lines, exported API only.
- Commits: conventional (`feat(scopes): ...`). No session ids.

## Found while planning

- **Existing bug, fixed in Task 1.** Luma is truncated with `| 0`. White computes `254.99999999999997`, so it reads 254; 62 of the 256 gray levels read one low. Without the fix, `clipHigh` is 0 on a pure white page.
- **Clipboard.** `navigator.clipboard.writeText` is reported blocked by permissions policy inside DevTools panels. `document.execCommand('copy')` there is unverified. Task 5 tries both and falls back to a selectable text box, so the feature works either way.

## Review Focus

1. Pure white, black, or gray frame: `clipHigh` is 1 on white, `neutral` is 1, `peaks` is `[]`, `hue12` is twelve zeros, and nothing is `NaN` (which serializes as `null`). Tests in Tasks 1, 3, 4.
2. Hue at the 0/360 seam, where blue sits (355): one peak, not two. Test in Task 3.
3. Image narrower than 16 px, or 0x0: `bands.length === min(16, width)`, no `NaN`. Tests in Tasks 2, 4.
4. Content script unreachable (`chrome://`, a tab opened before the extension loaded): copy still works; `url`, `title`, `scroll` are `null`. Human check in Task 5.
5. Clipboard blocked: the user gets the JSON in a selectable box, never a silent no-op. Human check in Task 5.

## File Structure

| File | Change | Responsibility |
|---|---|---|
| `vitest.config.ts` | create | Test discovery |
| `src/lib/scopes/image.ts` | create | `ScopeImage`, `luma709` |
| `src/lib/scopes/histogram.ts`, `waveform.ts`, `vectorscope.ts` | modify | Export compute, take `ScopeImage` |
| `src/lib/scopes/readings.ts` | create | Reduce compute output to `ScopeReadings` |
| `src/lib/scopes/test-helpers.ts` | create | `flat`, `binsAt` fixtures |
| `src/lib/scopes/compute.test.ts`, `readings.test.ts` | create | Unit tests |
| `src/lib/clipboard/copy-text.ts` | create | Copy with fallbacks |
| `src/lib/capture/tab-capture.ts` | modify | `FrameInfo.capturedAt` |
| `src/lib/messaging/protocol.ts`, `src/entrypoints/content.ts` | modify | `page/info` message |
| `src/entrypoints/devtools-panel/App.svelte` | modify | Button, handler, fallback box |

---

### Task 1: Test harness, `ScopeImage`, exported compute, luma fix

**Files:**
- Create: `vitest.config.ts`, `src/lib/scopes/image.ts`, `src/lib/scopes/test-helpers.ts`, `src/lib/scopes/compute.test.ts`
- Modify: `package.json`, `README.md:76-80`, `src/lib/scopes/histogram.ts:9-34`, `src/lib/scopes/waveform.ts:18-50,143-200`, `src/lib/scopes/vectorscope.ts:10-46,79,236`

**Interfaces:**
- Produces:

```ts
// image.ts
export interface ScopeImage { data: Uint8ClampedArray; width: number; height: number }
export function luma709(r: number, g: number, b: number): number; // BT.709, rounded integer 0-255

// histogram.ts
export function computeHistogram(image: ScopeImage): HistogramData;

// waveform.ts (computeBins renamed)
export type ChannelAccessor = (i: number, data: Uint8ClampedArray) => number;
export const lumaAccessor: ChannelAccessor;
export function computeWaveformBins(image: ScopeImage, outputWidth: number, accessor: ChannelAccessor): { bins: Uint32Array; max: number };

// vectorscope.ts (DEFAULT_SIZE renamed)
export const VECTORSCOPE_SIZE = 256;
export interface VectorscopeBins { bins: Uint32Array; max: number; size: number }
export function rgbToYcbcr(r: number, g: number, b: number): { cb: number; cr: number };
export function computeVectorscope(image: ScopeImage, size: number): VectorscopeBins;
export function computeTargets(saturation: number): Target[]; // Target exported too

// test-helpers.ts
export function flat(width: number, height: number, rgb: [number, number, number]): ScopeImage; // alpha 255
export function binsAt(points: Array<[px: number, py: number, count: number]>): VectorscopeBins; // size 256
```

Bin layouts do not change: waveform `bins[(255 - level) * outputWidth + x]`; vectorscope `bins[py * size + px]`.

- [ ] **Step 1: Add Vitest**

Run `bun add -d vitest`. Add script `"test": "vitest run"` to `package.json`. Create `vitest.config.ts` with `test.include: ['src/**/*.test.ts']`. No `WxtVitest` plugin: these files use no WXT auto-imports.

- [ ] **Step 2: Write the failing tests** in `compute.test.ts`

```ts
test('luma709 rounds: every gray level reads itself', () => {
  for (let v = 0; v < 256; v++) expect(luma709(v, v, v)).toBe(v);
});

test('computeHistogram counts white at luma 255', () => {
  const h = computeHistogram(flat(2, 1, [255, 255, 255]));
  expect(h.luma[255]).toBe(2);
  expect(h.r[255]).toBe(2);
});

test('computeWaveformBins: column is x, row is 255 - level', () => {
  const img = flat(2, 1, [0, 0, 0]);
  img.data.set([255, 255, 255, 255], 4);
  const { bins, max } = computeWaveformBins(img, 2, lumaAccessor);
  expect(bins[255 * 2 + 0]).toBe(1);
  expect(bins[0 * 2 + 1]).toBe(1);
  expect(max).toBe(1);
});

test('computeVectorscope puts gray in the center bin', () => {
  const v = computeVectorscope(flat(4, 4, [128, 128, 128]), VECTORSCOPE_SIZE);
  expect(v.bins[127 * 256 + 128]).toBe(16);
});
```

- [ ] **Step 3: Run to verify failure**

Run: `bun run test`
Expected: FAIL, cannot resolve `./image`.

- [ ] **Step 4: Implement**

- `luma709`: `Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)`. Use it at `histogram.ts:23` and in `lumaAccessor`; delete both inline formulas.
- Rename and export per Interfaces. Retype `ImageData` to `ScopeImage` on compute functions only; draw functions keep their signatures.

- [ ] **Step 5: Verify**

Run: `bun run test && bun run check`
Expected: 4 tests pass; svelte-check reports 0 errors.

- [ ] **Step 6: Commit**

Add `bun run test       # unit tests` to the README Develop block.

```bash
git add package.json bun.lock vitest.config.ts README.md src/lib/scopes
git commit -m "refactor(scopes): export DOM-free compute and fix luma rounding"
```

---

### Task 2: Tonal readings

**Files:**
- Create: `src/lib/scopes/readings.ts`, `src/lib/scopes/readings.test.ts`

**Interfaces:**
- Consumes: `ScopeImage`, `computeWaveformBins`, `lumaAccessor`, `flat`
- Produces:

```ts
export interface LevelStats {
  p1: number; p5: number; p50: number; p95: number; p99: number;
  mean: number; clipLow: number; clipHigh: number;
}
export interface WaveformBand { p5: number; p50: number; p95: number }
export const WAVEFORM_BANDS = 16;
export function summarizeLevels(bins: Uint32Array): LevelStats; // 256 bins in
export function coarseBins(bins: Uint32Array): number[];        // 16 shares out
export function summarizeWaveform(image: ScopeImage): WaveformBand[];
```

Rules:
- `pN`: lowest level whose cumulative count is at least N% of the total, as 0-100.
- `mean`: count-weighted mean level, as 0-100.
- `clipLow` / `clipHigh`: share at level 0 / level 255.
- Total 0: every field is 0.
- `coarseBins[i]`: share in levels `16i` to `16i + 15`.
- `summarizeWaveform`: `n = Math.min(WAVEFORM_BANDS, image.width)`; call `computeWaveformBins(image, n, lumaAccessor)`; per column, `p5` / `p50` / `p95` by the same percentile rule. Same bins as the drawn waveform. (O2)

- [ ] **Step 1: Write the failing tests**

```ts
test('summarizeLevels: half black, half white', () => {
  const bins = new Uint32Array(256);
  bins[0] = 100; bins[255] = 100;
  expect(summarizeLevels(bins)).toEqual({ p1: 0, p5: 0, p50: 0, p95: 100, p99: 100, mean: 50, clipLow: 0.5, clipHigh: 0.5 });
});

test('summarizeLevels: mid gray', () => {
  const bins = new Uint32Array(256);
  bins[128] = 10;
  expect(summarizeLevels(bins)).toEqual({ p1: 50, p5: 50, p50: 50, p95: 50, p99: 50, mean: 50, clipLow: 0, clipHigh: 0 });
  expect(coarseBins(bins)[8]).toBe(1);
});

test('summarizeLevels: empty bins give zeros, not NaN', () => {
  expect(summarizeLevels(new Uint32Array(256))).toEqual({ p1: 0, p5: 0, p50: 0, p95: 0, p99: 0, mean: 0, clipLow: 0, clipHigh: 0 });
  expect(coarseBins(new Uint32Array(256))).toEqual(new Array(16).fill(0));
});

test('summarizeWaveform: left half black, right half white', () => {
  const img = flat(32, 2, [0, 0, 0]);
  for (let y = 0; y < 2; y++) for (let x = 16; x < 32; x++) img.data.set([255, 255, 255], (y * 32 + x) * 4);
  const bands = summarizeWaveform(img);
  expect(bands).toHaveLength(16);
  expect(bands[7]).toEqual({ p5: 0, p50: 0, p95: 0 });
  expect(bands[8]).toEqual({ p5: 100, p50: 100, p95: 100 });
});

test('summarizeWaveform: image narrower than 16 px gets one band per column', () => {
  expect(summarizeWaveform(flat(4, 2, [9, 9, 9]))).toHaveLength(4);
});
```

- [ ] **Step 2: Run to verify failure.** `bun run test` fails: cannot resolve `./readings`.
- [ ] **Step 3: Implement** the three functions per Rules.
- [ ] **Step 4: Verify.** `bun run test && bun run check` pass.
- [ ] **Step 5: Commit**

```bash
git add src/lib/scopes/readings.ts src/lib/scopes/readings.test.ts
git commit -m "feat(scopes): tonal readings from histogram and waveform bins"
```

---

### Task 3: Vectorscope readings

**Files:**
- Modify: `src/lib/scopes/readings.ts`, `src/lib/scopes/readings.test.ts`

**Interfaces:**
- Consumes: `VectorscopeBins`, `computeVectorscope`, `computeTargets`, `VECTORSCOPE_SIZE`, `flat`, `binsAt`
- Produces:

```ts
export type TargetName = 'R' | 'Yl' | 'G' | 'Cy' | 'B' | 'Mg';
export interface HuePeak { hueDeg: number; sat: number; share: number }
export interface VectorscopeStats {
  targets: Record<TargetName, number>;
  neutral: number; satMean: number; satP95: number;
  hue12: number[]; peaks: HuePeak[];
}
export const NEUTRAL_SAT = 5;
export const PEAK_MIN_SHARE = 0.05;
export const MAX_PEAKS = 3;
export function summarizeVectorscope(v: VectorscopeBins): VectorscopeStats;
```

Algorithm (the tests pin its output; follow it exactly):

1. For each bin `(px, py)` with count `c > 0`:
   - `cb = px / (size - 1) * 255 - 128`, `cr = 127 - py / (size - 1) * 255`.
   - `sat = Math.hypot(cb, cr) / 127.5 * 100`. Percent of the outer ring; pure primaries reach 100-119, so do not clamp.
   - `deg = atan2(cr, cb)` in degrees, in `[0, 360)`. Counter-clockwise from +Cb, as the scope is drawn.
   - Add `c` to the total and to an integer saturation histogram at `Math.round(sat)`.
   - If `sat < NEUTRAL_SAT`: count as neutral and skip the rest.
   - Else add `c` to `hue12[floor(deg / 30)]` and to a 36-bin histogram `h[floor(deg / 10)]`; per 10-degree bin also sum `c * cos`, `c * sin`, `c * sat`.
2. `neutral = neutralCount / total`. `satMean = round(sum(sat * c) / total)` over all pixels. `satP95`: lowest integer saturation whose cumulative count is at least 95% of the total. `hue12[i] /= colored`, where `colored = total - neutralCount`.
3. Peaks, on the circular 36-bin histogram. Revised after review: the first version smoothed the histogram, which merged two colors two bins apart and dropped one.
   - Candidate when `h[k] > 0`, `h[k] >= h[k-1]`, and `h[k] > h[k+1]`.
   - `mass = h[k-1] + h[k] + h[k+1]`. Keep when `mass / colored >= PEAK_MIN_SHARE`.
   - Sort by mass descending, then `k` ascending. Accept greedily up to `MAX_PEAKS`.
   - A candidate exactly 2 bins from an accepted peak is accepted only when the bin between them holds less than half the smaller of the two peak bins. Otherwise it is ripple in one smear.
   - Each bin feeds one peak only. Per peak, over the bins of its 3-bin window not already taken: `hueDeg` = angle of the summed cos/sin, rounded, mod 360; `sat = round(sum(c * sat) / mass)`; `share = mass / total` (share of the whole frame).
4. `targets`: `atan2(cr, cb)` of `computeTargets(1)`, rounded, by label.
5. `total` or `colored` of 0: shares are 0, `peaks` is `[]`.

- [ ] **Step 1: Write the failing tests**

```ts
const blue = [255, 139] as const; // 355 degrees
const red = [99, 0] as const;     // 103 degrees
const center = [128, 127] as const;

test('gray frame: all neutral, no hue', () => {
  const s = summarizeVectorscope(computeVectorscope(flat(4, 4, [128, 128, 128]), VECTORSCOPE_SIZE));
  expect(s.neutral).toBe(1);
  expect(s.satMean).toBe(0);
  expect(s.satP95).toBe(0);
  expect(s.hue12).toEqual(new Array(12).fill(0));
  expect(s.peaks).toEqual([]);
});

test('targets match the drawn graticule', () => {
  expect(summarizeVectorscope(binsAt([])).targets).toEqual({ R: 103, Yl: 175, G: 230, Cy: 283, B: 355, Mg: 50 });
});

test('flat blue: one peak at the blue target', () => {
  const s = summarizeVectorscope(computeVectorscope(flat(4, 4, [0, 0, 255]), VECTORSCOPE_SIZE));
  expect(s.hue12[11]).toBe(1);
  expect(s.peaks).toEqual([{ hueDeg: 355, sat: 100, share: 1 }]);
});

test('hue straddling 0/360 is one peak', () => {
  const s = summarizeVectorscope(binsAt([[228, 130, 50], [228, 124, 50]]));
  expect(s.hue12[0]).toBe(0.5);
  expect(s.hue12[11]).toBe(0.5);
  expect(s.peaks).toEqual([{ hueDeg: 0, sat: 78, share: 1 }]);
});

test('two hues plus neutral', () => {
  const s = summarizeVectorscope(binsAt([[...red, 30], [...blue, 60], [...center, 10]]));
  expect(s.neutral).toBe(0.1);
  expect(s.satMean).toBe(91);
  expect(s.satP95).toBe(102);
  expect(s.hue12[3]).toBe(0.333);
  expect(s.hue12[11]).toBe(0.667);
  expect(s.peaks).toEqual([{ hueDeg: 355, sat: 100, share: 0.6 }, { hueDeg: 103, sat: 102, share: 0.3 }]);
});

test('a small accent on a neutral page still registers', () => {
  const s = summarizeVectorscope(binsAt([[...blue, 1], [...center, 99]]));
  expect(s.neutral).toBe(0.99);
  expect(s.peaks).toEqual([{ hueDeg: 355, sat: 100, share: 0.01 }]);
});

test('at most MAX_PEAKS peaks', () => {
  const s = summarizeVectorscope(binsAt([[...red, 25], [...blue, 25], [28, 116, 25], [157, 254, 25]]));
  expect(s.peaks).toHaveLength(3);
});
```

- [ ] **Step 2: Run to verify failure.** `bun run test` fails: `summarizeVectorscope` is not exported.
- [ ] **Step 3: Implement** per Algorithm.
- [ ] **Step 4: Verify.** `bun run test && bun run check` pass.
- [ ] **Step 5: Commit**

```bash
git add src/lib/scopes
git commit -m "feat(scopes): vectorscope readings with hue peaks"
```

---

### Task 4: `computeReadings` and the size budget

**Files:**
- Modify: `src/lib/scopes/readings.ts`, `src/lib/scopes/readings.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1-3, `computeHistogram`
- Produces:

```ts
export interface FrameMeta {
  url: string | null;
  title: string | null;
  source: [number, number];
  scroll: [number, number] | null;
  ageMs: number;
}
export interface ScopeReadings {
  v: 1;
  frame: FrameMeta & { analyzed: [number, number] };
  luma: LevelStats & { bins16: number[] };
  rgb: { r: LevelStats; g: LevelStats; b: LevelStats };
  waveform: { bands: WaveformBand[] };
  vectorscope: VectorscopeStats;
}
export function computeReadings(image: ScopeImage, frame: FrameMeta): ScopeReadings;
```

`analyzed` is `[image.width, image.height]`. The vectorscope uses `VECTORSCOPE_SIZE`.

Added after review: `url` is clipped to 300 characters and `title` to 100, measured as serialized JSON, ending in `…`. The numbers alone reach about 1.5 KB, so unclipped page text broke the 2 KB limit.

- [ ] **Step 1: Write the failing tests**

```ts
const frame: FrameMeta = { url: 'https://example.com/pricing?plan=team&ref=nav', title: 'Pricing', source: [1920, 1080], scroll: [0, 840], ageMs: 12 };

test('white frame reads as clipped white', () => {
  const r = computeReadings(flat(32, 32, [255, 255, 255]), frame);
  expect(r.v).toBe(1);
  expect(r.frame.analyzed).toEqual([32, 32]);
  expect(r.luma.clipHigh).toBe(1);
  expect(r.luma.p50).toBe(100);
  expect(r.rgb.r.clipHigh).toBe(1);
  expect(r.waveform.bands).toHaveLength(16);
  expect(r.vectorscope.neutral).toBe(1);
  expect(r.vectorscope.peaks).toEqual([]);
});

test('empty image serializes without NaN', () => {
  const json = JSON.stringify(computeReadings({ data: new Uint8ClampedArray(0), width: 0, height: 0 }, frame));
  expect(json).not.toContain('null');
  expect(JSON.parse(json).waveform.bands).toEqual([]);
});

test('a busy frame fits the 2 KB budget', () => {
  let s = 12345;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s >>> 24; };
  const img = flat(480, 270, [0, 0, 0]);
  for (let i = 0; i < img.data.length; i += 4) img.data.set([next(), next(), next()], i);
  expect(JSON.stringify(computeReadings(img, frame)).length).toBeLessThanOrEqual(2048);
});
```

The budget case measured 1424 bytes in a prototype.

- [ ] **Step 2: Run to verify failure.** `bun run test` fails: `computeReadings` is not exported.
- [ ] **Step 3: Implement** `computeReadings`.
- [ ] **Step 4: Verify.** `bun run test && bun run check` pass.
- [ ] **Step 5: Commit**

```bash
git add src/lib/scopes
git commit -m "feat(scopes): computeReadings summary under 2 KB"
```

---

### Task 5: Panel "Copy readings"

**Files:**
- Create: `src/lib/clipboard/copy-text.ts`
- Modify: `src/lib/capture/tab-capture.ts:72-78,119-126`, `src/lib/messaging/protocol.ts:13-21`, `src/entrypoints/content.ts:16-26`, `src/entrypoints/devtools-panel/App.svelte:160-168,233-246,272-281`

**Interfaces:**
- Consumes: `computeReadings`, `FrameMeta`
- Produces:

```ts
// tab-capture.ts: FrameInfo gains
capturedAt: number; // performance.now() when the frame was read

// protocol.ts
export interface PageInfo { url: string; title: string; scroll: [number, number] }
// PanelToContent gains { type: 'page/info' }; the content script answers with PageInfo

// copy-text.ts
/** Copies text; resolves false when every method is blocked. Never throws. */
export async function copyText(text: string): Promise<boolean>;
```

No unit tests: this task is DOM and extension APIs, and the repo has no browser harness. It is verified by type-check, build, and a human check.

- [ ] **Step 1: `capturedAt` and `page/info`**

- Set `capturedAt` where `FrameInfo` is built.
- `content.ts`: answer `page/info` with `{ url: location.href, title: document.title, scroll: [Math.round(scrollX), Math.round(scrollY)] }`.

- [ ] **Step 2: `copyText`**

Order: (1) `document.execCommand('copy')` on a temporary off-screen `<textarea>` with the text selected, removed afterward; (2) `navigator.clipboard.writeText`; (3) `false`. The Clipboard API goes second because it is the one reported blocked in DevTools panels.

- [ ] **Step 3: Panel**

- State: `copyState: 'idle' | 'copied' | 'manual'`, `manualJson: string | null`.
- `copyReadings()`:
  1. Snapshot `lastFrame`; return if null.
  2. Page info: `browser.tabs.sendMessage(inspectedTabId, { type: 'page/info' })` raced against 500 ms. Any failure or timeout gives `null`; do not surface an error.
  3. `ageMs = Math.round(performance.now() - frame.capturedAt)`, taken after step 2.
  4. `json = JSON.stringify(computeReadings(frame.imageData, meta))`, compact.
  5. `copyText(json)` true: `copyState = 'copied'`, back to `'idle'` after 1500 ms. False: `manualJson = json`, `copyState = 'manual'`.
- Button: in `.toolbar-group` after Stop, rendered only while `captureState === 'running'`, class `btn`, label `Copy readings` or `Copied`.
- Fallback strip, below the toolbar, while `copyState === 'manual'`: text `Clipboard blocked. Select and copy:`, a read-only `<textarea>` holding `manualJson` and selected on mount, and a `Dismiss` button using `.pill`. Lay it out like `.error-banner` with neutral colors (`--border`, `--surface-2`, `--text-secondary`).
- `stopCapture` resets `copyState` and `manualJson`.

- [ ] **Step 4: Verify**

Run: `bun run test && bun run check && bun run build`
Expected: all pass; build writes `.output/chrome-mv3`.

- [ ] **Step 5: Human check** (a person must do this; DevTools UI is out of reach of browser automation)

1. Load `.output/chrome-mv3` unpacked at `chrome://extensions`.
2. On any https page: `Alt+S`, DevTools, Scopes, Start capture, Copy readings. Paste into an editor. Expect valid JSON with `"v":1`, `frame.url` equal to the page URL, `frame.analyzed[0]` of 480 on a tab at least 480 px wide, `frame.ageMs` under 200, and length at most 2048.
3. Record which path ran: `Copied`, or the fallback strip. This settles the clipboard unknown.
4. Reload the extension at `chrome://extensions`, then repeat step 2 on a tab that was already open, without refreshing it. Expect a successful copy with `url`, `title`, `scroll` all `null`.
5. On a page with a pure `#fff` background, record `luma.p50` and `luma.clipHigh`. A `p50` below 100 measures the live color-pipeline offset the spec lists as unverified.

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat(panel): copy scope readings as JSON"
```
