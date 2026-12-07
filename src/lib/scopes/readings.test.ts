import { expect, test } from 'vitest';
import {
  coarseBins,
  computeReadings,
  summarizeLevels,
  summarizeVectorscope,
  summarizeWaveform,
  type FrameMeta,
} from './readings';
import { binsAt, flat } from './test-helpers';
import { VECTORSCOPE_SIZE, computeVectorscope } from './vectorscope';

test('summarizeLevels: half black, half white', () => {
  const bins = new Uint32Array(256);
  bins[0] = 100;
  bins[255] = 100;
  expect(summarizeLevels(bins)).toEqual({ p1: 0, p5: 0, p50: 0, p95: 100, p99: 100, mean: 50, clipLow: 0.5, clipHigh: 0.5 });
});

test('summarizeLevels: an even spread gives every field its own value', () => {
  const bins = new Uint32Array(256).fill(1);
  bins[255] = 0;
  expect(summarizeLevels(bins)).toEqual({ p1: 1, p5: 5, p50: 50, p95: 95, p99: 99, mean: 50, clipLow: 0.004, clipHigh: 0 });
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

const blue = [255, 139] as const; // 355 degrees
const red = [99, 0] as const; // 103 degrees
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

test('a stray hue under the minimum share is not a peak', () => {
  const s = summarizeVectorscope(binsAt([[...blue, 97], [...red, 3]]));
  expect(s.peaks).toEqual([{ hueDeg: 355, sat: 100, share: 0.97 }]);
});

test('two peaks never count the same pixels', () => {
  // 95, 105, 115 degrees with a dip in the middle: the middle bin belongs to one peak only.
  const s = summarizeVectorscope(binsAt([[119, 27, 50], [102, 30, 10], [86, 36, 40]]));
  expect(s.peaks.map((peak) => peak.share)).toEqual([0.6, 0.4]);
});

test('at most MAX_PEAKS peaks', () => {
  const s = summarizeVectorscope(binsAt([[...red, 25], [...blue, 25], [28, 116, 25], [157, 254, 25]]));
  expect(s.peaks).toHaveLength(3);
});

const blue600: [number, number, number] = [37, 99, 235]; // 334 degrees
const indigo600: [number, number, number] = [79, 70, 229]; // 358 degrees, two 10-degree bins from blue600

function nearbyColors(bluePixels: number, indigoPixels: number) {
  const img = flat(bluePixels + indigoPixels, 1, blue600);
  for (let x = bluePixels; x < bluePixels + indigoPixels; x++) img.data.set(indigo600, x * 4);
  return summarizeVectorscope(computeVectorscope(img, VECTORSCOPE_SIZE));
}

test('two colors two hue bins apart are two peaks', () => {
  expect(nearbyColors(5, 5).peaks).toEqual([
    { hueDeg: 334, sat: 66, share: 0.5 },
    { hueDeg: 358, sat: 61, share: 0.5 },
  ]);
});

test('the smaller of two nearby colors is kept', () => {
  expect(nearbyColors(7, 3).peaks).toEqual([
    { hueDeg: 334, sat: 66, share: 0.7 },
    { hueDeg: 358, sat: 61, share: 0.3 },
  ]);
});

test('nearby colors across the 0/360 seam are two peaks', () => {
  const s = summarizeVectorscope(binsAt([[206, 130, 50], [203, 107, 50]]));
  expect(s.peaks.map((peak) => peak.hueDeg)).toEqual([15, 358]);
});

test('ripple inside one smear is one peak holding all of it', () => {
  // 95, 105, 115 degrees: adjacent bins with no real dip between them.
  const s = summarizeVectorscope(binsAt([[119, 27, 30], [102, 30, 28], [86, 36, 31]]));
  expect(s.peaks).toEqual([{ hueDeg: 105, sat: 79, share: 1 }]);
});

test('three equal bins are one peak centered on the middle', () => {
  const s = summarizeVectorscope(binsAt([[119, 27, 30], [102, 30, 30], [86, 36, 30]]));
  expect(s.peaks).toEqual([{ hueDeg: 105, sat: 79, share: 1 }]);
});

test('a smear wider than a peak window is one peak, with only the window in its share', () => {
  // 85, 95, 105, 115 degrees.
  const s = summarizeVectorscope(binsAt([[137, 27, 30], [119, 27, 29], [102, 30, 29], [86, 36, 30]]));
  expect(s.peaks).toHaveLength(1);
  expect(s.peaks[0].share).toBe(0.746);
});

const frame: FrameMeta = {
  url: 'https://example.com/pricing?plan=team&ref=nav',
  title: 'Pricing',
  source: [1920, 1080],
  scroll: [0, 840],
  ageMs: 12,
};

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

test('luma weighs the channels: pure red reads 21, not 100', () => {
  const r = computeReadings(flat(4, 4, [255, 0, 0]), frame);
  expect(r.luma.p50).toBe(21);
  expect(r.waveform.bands[0].p50).toBe(21);
  expect(r.rgb.r.p50).toBe(100);
});

test('only the frame fields of the schema reach the output', () => {
  const extra = { ...frame, dpr: 2 } as FrameMeta;
  expect(Object.keys(computeReadings(flat(2, 2, [0, 0, 0]), extra).frame).sort()).toEqual(
    ['ageMs', 'analyzed', 'scroll', 'source', 'title', 'url'],
  );
});

test('pixel data that does not fit the stated size is refused, not half read', () => {
  // 3 bytes a pixel: the histogram would read all of it and the waveform a different part.
  const rgb = { data: new Uint8ClampedArray(8 * 8 * 3).fill(255), width: 8, height: 8 };
  expect(() => computeReadings(rgb, frame)).toThrow('Image data is 192 bytes; 8 x 8 RGBA needs 256');
});

test('empty image serializes without NaN', () => {
  const json = JSON.stringify(computeReadings({ data: new Uint8ClampedArray(0), width: 0, height: 0 }, frame));
  expect(json).not.toContain('null');
  expect(JSON.parse(json).waveform.bands).toEqual([]);
});

function busyImage() {
  let s = 12345;
  const next = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s >>> 24;
  };
  const img = flat(480, 270, [0, 0, 0]);
  for (let i = 0; i < img.data.length; i += 4) img.data.set([next(), next(), next()], i);
  return img;
}

test('a busy frame fits the 2 KB budget', () => {
  expect(JSON.stringify(computeReadings(busyImage(), frame)).length).toBeLessThanOrEqual(2048);
});

test('a long url and title are clipped to keep the 2 KB budget', () => {
  // Backslashes and quotes double when serialized, so the cap must count escaped length.
  const long: FrameMeta = { ...frame, url: `https://example.com/?q=${'\\'.repeat(3000)}`, title: '"'.repeat(500) };
  const r = computeReadings(busyImage(), long);
  expect(JSON.stringify(r).length).toBeLessThanOrEqual(2048);
  expect(r.frame.url?.startsWith('https://example.com/?q=')).toBe(true);
  expect(r.frame.url?.endsWith('…')).toBe(true);
  expect(r.frame.title?.endsWith('…')).toBe(true);
});

test('a url and title within the cap are not clipped', () => {
  const r = computeReadings(flat(2, 2, [0, 0, 0]), frame);
  expect(r.frame.url).toBe(frame.url);
  expect(r.frame.title).toBe(frame.title);
});
