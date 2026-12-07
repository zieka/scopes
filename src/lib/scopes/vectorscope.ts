import type { HistogramScale } from './histogram';
import type { ScopeImage } from './image';

export interface VectorscopeRenderOptions {
  scale?: HistogramScale;
  showTargets?: boolean;
  showRings?: boolean;
  showSkinLine?: boolean;
}

export const VECTORSCOPE_SIZE = 256;

/** BT.709 RGB → Y/Cb/Cr (full range, Cb/Cr in roughly -128..+127). */
export function rgbToYcbcr(r: number, g: number, b: number): { cb: number; cr: number } {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return {
    cb: (b - y) / 1.8556,
    cr: (r - y) / 1.5748,
  };
}

/** CbCr density map: bins[py * size + px], Cb left to right, Cr bottom to top. */
export interface VectorscopeBins {
  bins: Uint32Array;
  max: number;
  size: number;
}

export function computeVectorscope(image: ScopeImage, size: number): VectorscopeBins {
  const bins = new Uint32Array(size * size);
  const { data, width, height } = image;
  let max = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const { cb, cr } = rgbToYcbcr(data[idx], data[idx + 1], data[idx + 2]);
      const px = Math.max(0, Math.min(size - 1, Math.round(((cb + 128) / 255) * (size - 1))));
      const py = Math.max(0, Math.min(size - 1, Math.round(((127 - cr) / 255) * (size - 1))));
      const binIdx = py * size + px;
      const next = bins[binIdx] + 1;
      bins[binIdx] = next;
      if (next > max) max = next;
    }
  }

  return { bins, max, size };
}

function binsToImageData(
  v: VectorscopeBins,
  color: [number, number, number],
  scale: HistogramScale,
): ImageData {
  const output = new ImageData(v.size, v.size);
  if (v.max === 0) return output;
  const pixels = output.data;
  const logMax = Math.log(1 + v.max);
  const norm =
    scale === 'log' ? (val: number) => Math.log(1 + val) / logMax : (val: number) => val / v.max;
  const [rC, gC, bC] = color;
  for (let i = 0; i < v.bins.length; i++) {
    const c = v.bins[i];
    if (c === 0) continue;
    const alpha = Math.min(1, norm(c));
    const p = i * 4;
    pixels[p] = rC;
    pixels[p + 1] = gC;
    pixels[p + 2] = bC;
    pixels[p + 3] = Math.min(255, Math.round(alpha * 255));
  }
  return output;
}

export type TargetName = 'R' | 'Yl' | 'G' | 'Cy' | 'B' | 'Mg';

export interface Target {
  label: TargetName;
  cb: number;
  cr: number;
}

export function computeTargets(saturation: number): Target[] {
  const v = 255 * saturation;
  const entries: Array<{ label: TargetName; r: number; g: number; b: number }> = [
    { label: 'R', r: v, g: 0, b: 0 },
    { label: 'Yl', r: v, g: v, b: 0 },
    { label: 'G', r: 0, g: v, b: 0 },
    { label: 'Cy', r: 0, g: v, b: v },
    { label: 'B', r: 0, g: 0, b: v },
    { label: 'Mg', r: v, g: 0, b: v },
  ];
  return entries.map((c) => {
    const { cb, cr } = rgbToYcbcr(c.r, c.g, c.b);
    return { label: c.label, cb, cr };
  });
}

function cbcrToCanvas(
  cb: number,
  cr: number,
  plotX: number,
  plotY: number,
  plotSize: number,
): { x: number; y: number } {
  return {
    x: plotX + ((cb + 128) / 255) * plotSize,
    y: plotY + ((127 - cr) / 255) * plotSize,
  };
}

function drawChrome(
  ctx: CanvasRenderingContext2D,
  plotX: number,
  plotY: number,
  plotSize: number,
  opts: Required<Pick<VectorscopeRenderOptions, 'showTargets' | 'showRings' | 'showSkinLine'>>,
) {
  const cx = plotX + plotSize / 2;
  const cy = plotY + plotSize / 2;
  const radius = plotSize / 2;

  ctx.save();

  if (opts.showRings) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (const pct of [0.25, 0.5, 0.75, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * pct, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Center cross.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(plotX, cy);
  ctx.lineTo(plotX + plotSize, cy);
  ctx.moveTo(cx, plotY);
  ctx.lineTo(cx, plotY + plotSize);
  ctx.stroke();

  if (opts.showSkinLine) {
    // "I-line" skin tone axis ~123° from the positive Cb axis.
    // Draws a subtle diagonal through the origin.
    const angle = (123 * Math.PI) / 180;
    const dx = Math.cos(angle) * radius;
    const dy = -Math.sin(angle) * radius;
    ctx.strokeStyle = 'rgba(255, 200, 170, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - dx, cy - dy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (opts.showTargets) {
    const targets = computeTargets(0.75);
    ctx.font = '9px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const t of targets) {
      const { x: tx, y: ty } = cbcrToCanvas(t.cb, t.cr, plotX, plotY, plotSize);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx - 3.5, ty - 3.5, 7, 7);

      // Label offset outward from center so labels don't overlap the target.
      const dx = tx - cx;
      const dy = ty - cy;
      const len = Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
      const labelX = tx + (dx / len) * 12;
      const labelY = ty + (dy / len) * 12;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fillText(t.label, labelX, labelY);
    }
  }

  ctx.restore();
}

function blitImageData(
  ctx: CanvasRenderingContext2D,
  imageData: ImageData,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const source = document.createElement('canvas');
  source.width = imageData.width;
  source.height = imageData.height;
  const sctx = source.getContext('2d');
  if (!sctx) return;
  sctx.putImageData(imageData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, x, y, w, h);
}

export function drawVectorscope(
  canvas: HTMLCanvasElement,
  imageData: ImageData,
  options: VectorscopeRenderOptions = {},
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scale = options.scale ?? 'log';
  const showTargets = options.showTargets ?? true;
  const showRings = options.showRings ?? true;
  const showSkinLine = options.showSkinLine ?? true;

  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  const targetW = Math.max(1, Math.round(cssW * dpr));
  const targetH = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  // Inscribed square for the vectorscope plot, centered in the canvas.
  const plotSize = Math.min(w, h);
  const plotX = (w - plotSize) / 2;
  const plotY = (h - plotSize) / 2;

  drawChrome(ctx, plotX, plotY, plotSize, { showTargets, showRings, showSkinLine });

  const v = computeVectorscope(imageData, VECTORSCOPE_SIZE);
  const img = binsToImageData(v, [180, 255, 200], scale);
  blitImageData(ctx, img, plotX, plotY, plotSize, plotSize);
}
