import { luma709, type ScopeImage } from './image';

export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  max: number;
}

export function computeHistogram(image: ScopeImage): HistogramData {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);
  const data = image.data;

  for (let i = 0; i < data.length; i += 4) {
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    r[rv]++;
    g[gv]++;
    b[bv]++;
    luma[luma709(rv, gv, bv)]++;
  }

  let max = 0;
  for (let i = 0; i < 256; i++) {
    if (r[i] > max) max = r[i];
    if (g[i] > max) max = g[i];
    if (b[i] > max) max = b[i];
  }
  return { r, g, b, luma, max };
}

export type HistogramScale = 'linear' | 'log';
export type HistogramMode = 'overlay' | 'parade' | 'luma';

export interface HistogramRenderOptions {
  scale?: HistogramScale;
  mode?: HistogramMode;
}

export function drawHistogram(
  canvas: HTMLCanvasElement,
  hist: HistogramData,
  options: HistogramRenderOptions = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scale = options.scale ?? 'log';
  const mode = options.mode ?? 'overlay';

  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  const targetW = Math.max(1, Math.round(cssWidth * dpr));
  const targetH = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  drawGrid(ctx, w, h);

  if (hist.max === 0) return;

  const norm =
    scale === 'log'
      ? (v: number) => Math.log(1 + v) / Math.log(1 + hist.max)
      : (v: number) => v / hist.max;

  if (mode === 'luma') {
    drawChannelTrace(ctx, hist.luma, norm, w, h, 'rgba(220, 220, 220, 0.9)', 'source-over');
    return;
  }

  if (mode === 'parade') {
    const slice = Math.floor(w / 3);
    drawChannelTrace(ctx, hist.r, norm, slice, h, 'rgba(255, 90, 90, 0.95)', 'source-over', 0);
    drawChannelTrace(ctx, hist.g, norm, slice, h, 'rgba(90, 230, 130, 0.95)', 'source-over', slice);
    drawChannelTrace(ctx, hist.b, norm, w - slice * 2, h, 'rgba(110, 150, 255, 0.95)', 'source-over', slice * 2);
    return;
  }

  // overlay (default) — additive blending via 'lighter'
  drawChannelTrace(ctx, hist.r, norm, w, h, 'rgba(255, 70, 70, 0.75)', 'lighter');
  drawChannelTrace(ctx, hist.g, norm, w, h, 'rgba(60, 220, 110, 0.75)', 'lighter');
  drawChannelTrace(ctx, hist.b, norm, w, h, 'rgba(90, 130, 255, 0.75)', 'lighter');
  ctx.globalCompositeOperation = 'source-over';
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const x = Math.round((i * w) / 4) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChannelTrace(
  ctx: CanvasRenderingContext2D,
  bins: Uint32Array,
  norm: (value: number) => number,
  w: number,
  h: number,
  fillStyle: string,
  compositeOperation: GlobalCompositeOperation,
  xOffset = 0,
) {
  ctx.save();
  ctx.globalCompositeOperation = compositeOperation;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(xOffset, h);
  for (let i = 0; i < 256; i++) {
    const x = xOffset + (i / 255) * w;
    const y = h - norm(bins[i]) * h;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(xOffset + w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
