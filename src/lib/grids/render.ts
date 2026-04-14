import type { GridKind } from '@/lib/messaging/protocol';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface GridRenderOptions {
  /** Any CSS color string. Used for strokes on all grids and fill-tint on columnar. */
  color: string;
  /** Stroke opacity 0..1. Defaults to 0.55 for lines, 0.3 for soft rects. */
  strokeOpacity?: number;
  /** Columnar-only: number of columns. Defaults to 12. */
  columns?: number;
  /** Columnar-only: gutter width in pixels. Defaults to 16. */
  gutter?: number;
}

const DEFAULT_OPTIONS: Required<GridRenderOptions> = {
  color: '#ffffff',
  strokeOpacity: 0.55,
  columns: 12,
  gutter: 16,
};

function withDefaults(options: GridRenderOptions): Required<GridRenderOptions> {
  return {
    color: options.color ?? DEFAULT_OPTIONS.color,
    strokeOpacity: options.strokeOpacity ?? DEFAULT_OPTIONS.strokeOpacity,
    columns: options.columns ?? DEFAULT_OPTIONS.columns,
    gutter: options.gutter ?? DEFAULT_OPTIONS.gutter,
  };
}

/** Remove every grid group from the overlay. */
export function clearAllGrids(svg: SVGSVGElement): void {
  svg.querySelectorAll('g[data-grid]').forEach((g) => g.remove());
}

/**
 * Mutually-exclusive grid selection: clears any existing grid and renders
 * the requested one with the given options. Pass null to show no grid.
 */
export function setActiveGrid(
  svg: SVGSVGElement,
  kind: GridKind | null,
  options: GridRenderOptions,
): void {
  clearAllGrids(svg);
  if (kind == null) return;

  const resolved = withDefaults(options);
  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('data-grid', kind);
  svg.appendChild(group);

  switch (kind) {
    case 'thirds':
      drawThirds(group, resolved);
      break;
    case 'golden':
      drawGolden(group, resolved);
      break;
    case 'columnar':
      drawColumnar(group, resolved);
      break;
    case 'center':
      drawCenter(group, resolved);
      break;
  }
}

function makeLine(
  x1: number | string,
  y1: number | string,
  x2: number | string,
  y2: number | string,
  stroke: string,
): SVGLineElement {
  const line = document.createElementNS(SVG_NS, 'line');
  line.setAttribute('x1', String(x1));
  line.setAttribute('y1', String(y1));
  line.setAttribute('x2', String(x2));
  line.setAttribute('y2', String(y2));
  line.setAttribute('stroke', stroke);
  line.setAttribute('stroke-width', '1');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  return line;
}

function makeRect(
  x: number | string,
  y: number | string,
  width: number | string,
  height: number | string,
  options: {
    fill?: string;
    stroke?: string;
    dashed?: boolean;
  } = {},
): SVGRectElement {
  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', String(x));
  rect.setAttribute('y', String(y));
  rect.setAttribute('width', String(width));
  rect.setAttribute('height', String(height));
  rect.setAttribute('fill', options.fill ?? 'none');
  if (options.stroke) {
    rect.setAttribute('stroke', options.stroke);
    rect.setAttribute('stroke-width', '1');
    rect.setAttribute('vector-effect', 'non-scaling-stroke');
  }
  if (options.dashed) rect.setAttribute('stroke-dasharray', '4 4');
  return rect;
}

function colorWithAlpha(color: string, alpha: number): string {
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  return {
    r: parseInt(m[1], 16),
    g: parseInt(m[2], 16),
    b: parseInt(m[3], 16),
  };
}

function drawThirds(g: SVGGElement, o: Required<GridRenderOptions>) {
  const stroke = colorWithAlpha(o.color, o.strokeOpacity);
  g.appendChild(makeLine('33.3333%', '0', '33.3333%', '100%', stroke));
  g.appendChild(makeLine('66.6666%', '0', '66.6666%', '100%', stroke));
  g.appendChild(makeLine('0', '33.3333%', '100%', '33.3333%', stroke));
  g.appendChild(makeLine('0', '66.6666%', '100%', '66.6666%', stroke));
}

function drawGolden(g: SVGGElement, o: Required<GridRenderOptions>) {
  const stroke = colorWithAlpha(o.color, o.strokeOpacity);
  g.appendChild(makeLine('38.2%', '0', '38.2%', '100%', stroke));
  g.appendChild(makeLine('61.8%', '0', '61.8%', '100%', stroke));
  g.appendChild(makeLine('0', '38.2%', '100%', '38.2%', stroke));
  g.appendChild(makeLine('0', '61.8%', '100%', '61.8%', stroke));
}

function drawCenter(g: SVGGElement, o: Required<GridRenderOptions>) {
  const stroke = colorWithAlpha(o.color, o.strokeOpacity);
  const strokeSoft = colorWithAlpha(o.color, Math.max(0.15, o.strokeOpacity * 0.55));
  g.appendChild(makeLine('50%', '0', '50%', '100%', stroke));
  g.appendChild(makeLine('0', '50%', '100%', '50%', stroke));
  g.appendChild(makeRect('5%', '5%', '90%', '90%', { stroke: strokeSoft, dashed: true }));
  g.appendChild(makeRect('10%', '10%', '80%', '80%', { stroke: strokeSoft, dashed: true }));
}

function drawColumnar(g: SVGGElement, o: Required<GridRenderOptions>) {
  const columns = Math.max(1, Math.min(48, Math.round(o.columns)));
  const gutter = Math.max(0, o.gutter);
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const totalGutter = gutter * (columns - 1);
  const columnWidth = Math.max(0, (viewportWidth - totalGutter) / columns);
  const fill = colorWithAlpha(o.color, Math.min(0.18, o.strokeOpacity * 0.22));
  const stroke = colorWithAlpha(o.color, Math.min(0.6, o.strokeOpacity * 0.9));

  for (let i = 0; i < columns; i++) {
    const x = i * (columnWidth + gutter);
    g.appendChild(
      makeRect(x, 0, columnWidth, viewportHeight, {
        fill,
        stroke,
      }),
    );
  }
}
