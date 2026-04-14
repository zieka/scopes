import type { HistogramScale } from './histogram';

export type WaveformMode = 'luma' | 'parade' | 'rgb';

export interface WaveformRenderOptions {
  mode?: WaveformMode;
  scale?: HistogramScale;
}

const BIN_HEIGHT = 256;
const DEFAULT_OUTPUT_WIDTH = 512;

/**
 * Builds a 2D density map from an ImageData for a single channel or luma.
 * The returned buffer is row-major with bins.length === outputWidth * 256.
 * Row 0 corresponds to value 255 (top of the waveform); row 255 to value 0.
 */
function computeBins(
  imageData: ImageData,
  outputWidth: number,
  accessor: (i: number, data: Uint8ClampedArray) => number,
): { bins: Uint32Array; max: number } {
  const { data, width: srcW, height: srcH } = imageData;
  const bins = new Uint32Array(outputWidth * BIN_HEIGHT);
  let max = 0;
  const step = outputWidth / srcW;

  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const idx = (y * srcW + x) * 4;
      const v = accessor(idx, data);
      const outY = 255 - (v & 0xff);
      const outX = Math.min(outputWidth - 1, (x * step) | 0);
      const binIdx = outY * outputWidth + outX;
      const next = bins[binIdx] + 1;
      bins[binIdx] = next;
      if (next > max) max = next;
    }
  }

  return { bins, max };
}

function lumaAccessor(i: number, d: Uint8ClampedArray): number {
  return (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) | 0;
}

function channelAccessor(offset: 0 | 1 | 2): (i: number, d: Uint8ClampedArray) => number {
  return (i, d) => d[i + offset];
}

function binsToImageData(
  bins: Uint32Array,
  max: number,
  outputWidth: number,
  color: [number, number, number],
  scale: HistogramScale,
): ImageData {
  const output = new ImageData(outputWidth, BIN_HEIGHT);
  if (max === 0) return output;
  const pixels = output.data;
  const logMax = Math.log(1 + max);
  const norm =
    scale === 'log' ? (v: number) => Math.log(1 + v) / logMax : (v: number) => v / max;

  const [r, g, b] = color;
  for (let i = 0; i < bins.length; i++) {
    const v = bins[i];
    if (v === 0) continue;
    const alpha = Math.min(1, norm(v));
    const pIdx = i * 4;
    pixels[pIdx] = r;
    pixels[pIdx + 1] = g;
    pixels[pIdx + 2] = b;
    pixels[pIdx + 3] = Math.min(255, Math.round(alpha * 255));
  }
  return output;
}

// Scratch offscreen canvases for blitting. Reused across frames to avoid
// allocation churn at 30fps.
const scratchCanvas =
  typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(DEFAULT_OUTPUT_WIDTH, BIN_HEIGHT)
    : null;

function blitImageData(
  ctx: CanvasRenderingContext2D,
  imageData: ImageData,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const source: HTMLCanvasElement | OffscreenCanvas =
    scratchCanvas && scratchCanvas.width === imageData.width && scratchCanvas.height === imageData.height
      ? scratchCanvas
      : (() => {
          const c = document.createElement('canvas');
          c.width = imageData.width;
          c.height = imageData.height;
          return c;
        })();

  const sctx = (source as HTMLCanvasElement).getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!sctx) return;
  sctx.putImageData(imageData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source as CanvasImageSource, x, y, w, h);
}

function resizeCanvasForDpr(canvas: HTMLCanvasElement): { w: number; h: number } {
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const targetH = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { w: canvas.width, h: canvas.height };
}

function drawVerticalGuides(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  // Horizontal gridlines at 25/50/75% (IRE-like).
  for (let i = 1; i < 4; i++) {
    const y = Math.round((i * h) / 4) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWaveform(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
  options: WaveformRenderOptions = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mode = options.mode ?? 'luma';
  const scale = options.scale ?? 'log';
  const { w, h } = resizeCanvasForDpr(canvas);

  drawVerticalGuides(ctx, w, h);

  if (mode === 'luma') {
    const { bins, max } = computeBins(imageData, DEFAULT_OUTPUT_WIDTH, lumaAccessor);
    const img = binsToImageData(bins, max, DEFAULT_OUTPUT_WIDTH, [180, 255, 200], scale);
    blitImageData(ctx, img, 0, 0, w, h);
    return;
  }

  const r = computeBins(imageData, DEFAULT_OUTPUT_WIDTH, channelAccessor(0));
  const g = computeBins(imageData, DEFAULT_OUTPUT_WIDTH, channelAccessor(1));
  const b = computeBins(imageData, DEFAULT_OUTPUT_WIDTH, channelAccessor(2));

  const rImg = binsToImageData(r.bins, r.max, DEFAULT_OUTPUT_WIDTH, [255, 80, 80], scale);
  const gImg = binsToImageData(g.bins, g.max, DEFAULT_OUTPUT_WIDTH, [80, 230, 110], scale);
  const bImg = binsToImageData(b.bins, b.max, DEFAULT_OUTPUT_WIDTH, [100, 140, 255], scale);

  if (mode === 'parade') {
    const sliceW = Math.floor(w / 3);
    blitImageData(ctx, rImg, 0, 0, sliceW, h);
    blitImageData(ctx, gImg, sliceW, 0, sliceW, h);
    blitImageData(ctx, bImg, sliceW * 2, 0, w - sliceW * 2, h);
    // Thin divider lines between channels.
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      const x = Math.round((i * w) / 3) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // rgb (overlay) — additive compositing so overlapping channels produce
  // brighter, desaturated pixels (white in the brightest common bands).
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  blitImageData(ctx, rImg, 0, 0, w, h);
  blitImageData(ctx, gImg, 0, 0, w, h);
  blitImageData(ctx, bImg, 0, 0, w, h);
  ctx.restore();
}
