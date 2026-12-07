import { computeHistogram } from './histogram';
import type { ScopeImage } from './image';
import {
  VECTORSCOPE_SIZE,
  computeTargets,
  computeVectorscope,
  type TargetName,
  type VectorscopeBins,
} from './vectorscope';
import { computeWaveformBins, lumaAccessor } from './waveform';

/** Tonal summary of one channel. Percentiles and mean are levels 0-100; clips are shares 0-1. */
export interface LevelStats {
  p1: number;
  p5: number;
  p50: number;
  p95: number;
  p99: number;
  mean: number;
  clipLow: number;
  clipHigh: number;
}

export interface WaveformBand {
  p5: number;
  p50: number;
  p95: number;
}

/** A dominant hue: the 30 degrees around a center. `share` is of the whole frame, neutral pixels included. */
export interface HuePeak {
  hueDeg: number;
  sat: number;
  share: number;
}

/**
 * Chroma summary. Angles are degrees counter-clockwise from +Cb, as drawn; `targets` holds the six target colors'.
 * Saturation is percent of the outer ring, unclamped.
 */
export interface VectorscopeStats {
  targets: Record<TargetName, number>;
  neutral: number;
  satMean: number;
  satP95: number;
  hue12: number[];
  peaks: HuePeak[];
}

/**
 * Where and when the frame came from. Page fields are null when the page cannot be reached.
 * For an image file they are all null, and so is `ageMs`: a file has no capture time.
 */
export interface FrameMeta {
  url: string | null;
  title: string | null;
  source: [number, number];
  scroll: [number, number] | null;
  ageMs: number | null;
}

/** One frame's scopes as numbers. Describes the frame; holds no judgment of it. */
export interface ScopeReadings {
  v: 1;
  frame: FrameMeta & { analyzed: [number, number] };
  luma: LevelStats & { bins16: number[] };
  rgb: { r: LevelStats; g: LevelStats; b: LevelStats };
  waveform: { bands: WaveformBand[] };
  vectorscope: VectorscopeStats;
}

const WAVEFORM_BANDS = 16;
// Saturation below this counts as neutral and carries no hue.
const NEUTRAL_SAT = 5;
// A hue peak must hold at least this share of the non-neutral pixels.
const PEAK_MIN_SHARE = 0.05;
const MAX_PEAKS = 3;

const RING_RADIUS = 127.5;
const HUE_BINS = 36;
// NOTE: the CbCr square's corner sits at 142% of the ring, so 150 covers every bin.
const MAX_SAT = 150;

// NOTE: the numbers alone reach about 1.5 KB, so page text gets what is left of the 2 KB budget.
const URL_MAX = 300;
const TITLE_MAX = 100;

const toLevel = (value: number) => Math.round((value / 255) * 100);
// An empty total reads as 0, so no share is ever NaN.
const toShare = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 1000) / 1000);

function percentile(counts: ArrayLike<number>, total: number, percent: number): number {
  if (total === 0) return 0;
  const need = (total * percent) / 100;
  let cumulative = 0;
  for (let i = 0; i < counts.length; i++) {
    cumulative += counts[i];
    if (cumulative >= need) return i;
  }
  return counts.length - 1;
}

/** Summarizes a 256-bin level histogram. An empty histogram reads as all zeros. */
export function summarizeLevels(bins: Uint32Array): LevelStats {
  let total = 0;
  let sum = 0;
  for (let v = 0; v < 256; v++) {
    total += bins[v];
    sum += v * bins[v];
  }
  const at = (percent: number) => toLevel(percentile(bins, total, percent));
  return {
    p1: at(1),
    p5: at(5),
    p50: at(50),
    p95: at(95),
    p99: at(99),
    mean: total === 0 ? 0 : toLevel(sum / total),
    clipLow: toShare(bins[0], total),
    clipHigh: toShare(bins[255], total),
  };
}

/** Folds a 256-bin histogram into 16 shares; entry i covers levels 16i to 16i + 15. */
export function coarseBins(bins: Uint32Array): number[] {
  const counts = new Array<number>(16).fill(0);
  let total = 0;
  for (let v = 0; v < 256; v++) {
    counts[v >> 4] += bins[v];
    total += bins[v];
  }
  return counts.map((count) => toShare(count, total));
}

/** Luma spread per vertical band, left to right, read from the same bins the waveform draws. */
export function summarizeWaveform(image: ScopeImage): WaveformBand[] {
  // NOTE: one band per column at most, so a narrow image never yields an empty band.
  const bandCount = Math.min(WAVEFORM_BANDS, image.width);
  const { bins } = computeWaveformBins(image, bandCount, lumaAccessor);
  const bands: WaveformBand[] = [];
  const column = new Uint32Array(256);
  for (let x = 0; x < bandCount; x++) {
    for (let v = 0; v < 256; v++) column[v] = bins[(255 - v) * bandCount + x];
    const { p5, p50, p95 } = summarizeLevels(column);
    bands.push({ p5, p50, p95 });
  }
  return bands;
}

// NOTE: returns [0, 360]. A tiny negative angle rounds up to exactly 360, so callers wrap with a modulo.
function toDegrees(radians: number): number {
  const degrees = (radians * 180) / Math.PI;
  return degrees < 0 ? degrees + 360 : degrees;
}

const wrapHue = (k: number) => (k + HUE_BINS) % HUE_BINS;

interface HueSums {
  count: Float64Array;
  cos: Float64Array;
  sin: Float64Array;
  sat: Float64Array;
}

function pickPeaks(sums: HueSums, colored: number, total: number): HuePeak[] {
  const { count } = sums;
  // A peak is the 30 degrees around a center bin. Centers compete on the pixels in that window, so a smear
  // is centered on its middle, not on whichever bin ripples highest.
  const windowMass = Float64Array.from({ length: HUE_BINS }, (_, k) => {
    const before = count[wrapHue(k - 1)];
    const after = count[wrapHue(k + 1)];
    // NOTE: a bin under half of both neighbors is the gap between two colors. As a center it would merge them.
    return count[k] * 2 < Math.min(before, after) ? -1 : before + count[k] + after;
  });
  // Ties go to the bin with more of its own pixels: an empty bin beside a color covers it too, off center.
  const rank = (a: number, b: number) => windowMass[a] - windowMass[b] || count[a] - count[b];

  const candidates: Array<{ k: number; mass: number }> = [];
  for (let k = 0; k < HUE_BINS; k++) {
    // NOTE: >= on one side, > on the other, so a flat run yields one peak and a uniform circle none.
    if (count[k] === 0 || rank(k, wrapHue(k - 1)) < 0 || rank(k, wrapHue(k + 1)) <= 0) continue;
    if (windowMass[k] / colored >= PEAK_MIN_SHARE) candidates.push({ k, mass: windowMass[k] });
  }
  candidates.sort((a, b) => b.mass - a.mass || a.k - b.k);

  // Each bin feeds one peak only, so two peaks never count the same pixels.
  const taken = new Uint8Array(HUE_BINS);
  const peaks: HuePeak[] = [];
  for (const { k } of candidates.slice(0, MAX_PEAKS)) {
    let mass = 0;
    let cos = 0;
    let sin = 0;
    let sat = 0;
    for (const offset of [-1, 0, 1]) {
      const bin = wrapHue(k + offset);
      if (taken[bin]) continue;
      taken[bin] = 1;
      mass += count[bin];
      cos += sums.cos[bin];
      sin += sums.sin[bin];
      sat += sums.sat[bin];
    }
    peaks.push({
      hueDeg: Math.round(toDegrees(Math.atan2(sin, cos))) % 360,
      sat: Math.round(sat / mass),
      share: toShare(mass, total),
    });
  }
  return peaks;
}

function targetAngles(): Record<TargetName, number> {
  const angles: Record<TargetName, number> = { R: 0, Yl: 0, G: 0, Cy: 0, B: 0, Mg: 0 };
  for (const target of computeTargets(1)) {
    angles[target.label] = Math.round(toDegrees(Math.atan2(target.cr, target.cb))) % 360;
  }
  return angles;
}

/** Summarizes the CbCr density map the vectorscope draws. No pixels reads as zeros and no peaks. */
export function summarizeVectorscope(v: VectorscopeBins): VectorscopeStats {
  const { bins, size } = v;
  const satCounts = new Uint32Array(MAX_SAT + 1);
  const hue12 = new Array<number>(12).fill(0);
  const sums: HueSums = {
    count: new Float64Array(HUE_BINS),
    cos: new Float64Array(HUE_BINS),
    sin: new Float64Array(HUE_BINS),
    sat: new Float64Array(HUE_BINS),
  };
  let total = 0;
  let neutral = 0;
  let satSum = 0;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const count = bins[py * size + px];
      if (count === 0) continue;
      const cb = (px / (size - 1)) * 255 - 128;
      const cr = 127 - (py / (size - 1)) * 255;
      const sat = (Math.hypot(cb, cr) / RING_RADIUS) * 100;
      total += count;
      satSum += sat * count;
      satCounts[Math.min(MAX_SAT, Math.round(sat))] += count;
      if (sat < NEUTRAL_SAT) {
        neutral += count;
        continue;
      }
      const radians = Math.atan2(cr, cb);
      const degrees = toDegrees(radians);
      hue12[Math.floor(degrees / 30) % 12] += count;
      const k = Math.floor(degrees / 10) % HUE_BINS;
      sums.count[k] += count;
      sums.cos[k] += count * Math.cos(radians);
      sums.sin[k] += count * Math.sin(radians);
      sums.sat[k] += count * sat;
    }
  }

  const colored = total - neutral;
  return {
    targets: targetAngles(),
    neutral: toShare(neutral, total),
    satMean: total === 0 ? 0 : Math.round(satSum / total),
    satP95: percentile(satCounts, total, 95),
    hue12: hue12.map((count) => toShare(count, colored)),
    peaks: colored === 0 ? [] : pickPeaks(sums, colored, total),
  };
}

function clip(text: string | null, max: number): string | null {
  // Measures the serialized form, because JSON escaping doubles quotes and backslashes.
  const serializedLength = (value: string) => JSON.stringify(value).length - 2;
  if (text === null || serializedLength(text) <= max) return text;
  let kept = text.slice(0, max - 1);
  while (serializedLength(kept) > max - 1) kept = kept.slice(0, -1);
  return `${kept}…`;
}

/** Reduces one frame to compact scope readings, from the same bins the scopes draw. */
export function computeReadings(image: ScopeImage, frame: FrameMeta): ScopeReadings {
  // The histogram trusts data.length and the other scopes trust width and height. A mismatch must not
  // become readings that disagree with each other.
  const expected = image.width * image.height * 4;
  if (image.data.length !== expected) {
    throw new Error(`Image data is ${image.data.length} bytes; ${image.width} x ${image.height} RGBA needs ${expected}`);
  }
  const histogram = computeHistogram(image);
  return {
    v: 1,
    // Listed, not spread: a caller's extra key must not reach agents without a schema change.
    frame: {
      url: clip(frame.url, URL_MAX),
      title: clip(frame.title, TITLE_MAX),
      source: frame.source,
      scroll: frame.scroll,
      ageMs: frame.ageMs,
      analyzed: [image.width, image.height],
    },
    luma: { ...summarizeLevels(histogram.luma), bins16: coarseBins(histogram.luma) },
    rgb: {
      r: summarizeLevels(histogram.r),
      g: summarizeLevels(histogram.g),
      b: summarizeLevels(histogram.b),
    },
    waveform: { bands: summarizeWaveform(image) },
    vectorscope: summarizeVectorscope(computeVectorscope(image, VECTORSCOPE_SIZE)),
  };
}
