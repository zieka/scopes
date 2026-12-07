import { expect, test } from 'vitest';
import { analysisSize, luma709 } from './image';
import { flat } from './test-helpers';
import { computeWaveformBins, lumaAccessor } from './waveform';

test('luma709 rounds: every gray level reads itself', () => {
  for (let v = 0; v < 256; v++) expect(luma709(v, v, v)).toBe(v);
});

test('analysisSize caps width at 480, keeps the shape, and never enlarges', () => {
  expect(analysisSize(1000, 333)).toEqual([480, 160]);
  expect(analysisSize(64, 32)).toEqual([64, 32]);
  expect(analysisSize(4000, 1)).toEqual([480, 1]);
});

test('computeWaveformBins: column is x, row is 255 - level', () => {
  const img = flat(2, 1, [0, 0, 0]);
  img.data.set([255, 255, 255, 255], 4);
  const { bins, max } = computeWaveformBins(img, 2, lumaAccessor);
  expect(bins[255 * 2 + 0]).toBe(1);
  expect(bins[0 * 2 + 1]).toBe(1);
  expect(max).toBe(1);
});
