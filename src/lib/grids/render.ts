import type { GridKind } from '@/lib/messaging/protocol';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STROKE = 'rgba(255, 255, 255, 0.55)';
const STROKE_SOFT = 'rgba(255, 255, 255, 0.3)';
const FILL_SOFT = 'rgba(110, 231, 183, 0.06)';
const ACCENT = 'rgba(110, 231, 183, 0.4)';

export interface GridState {
  thirds: boolean;
  golden: boolean;
  columnar: boolean;
  center: boolean;
}

export const defaultGridState: GridState = {
  thirds: false,
  golden: false,
  columnar: false,
  center: false,
};

/**
 * Ensures a group exists for `kind` and redraws its contents if enabled;
 * removes the group entirely if disabled.
 */
export function renderGrid(svg: SVGSVGElement, kind: GridKind, enabled: boolean): void {
  const existing = svg.querySelector(`g[data-grid="${kind}"]`);
  if (!enabled) {
    existing?.remove();
    return;
  }

  const group = existing ?? document.createElementNS(SVG_NS, 'g');
  group.setAttribute('data-grid', kind);
  if (!existing) svg.appendChild(group);

  while (group.firstChild) group.removeChild(group.firstChild);

  switch (kind) {
    case 'thirds':
      drawThirds(group as SVGGElement);
      break;
    case 'golden':
      drawGolden(group as SVGGElement);
      break;
    case 'columnar':
      drawColumnar(group as SVGGElement);
      break;
    case 'center':
      drawCenter(group as SVGGElement);
      break;
  }
}

export function renderAllGrids(svg: SVGSVGElement, state: GridState): void {
  (Object.keys(state) as GridKind[]).forEach((kind) => {
    renderGrid(svg, kind, state[kind]);
  });
}

function makeLine(
  x1: number | string,
  y1: number | string,
  x2: number | string,
  y2: number | string,
  stroke = STROKE,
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
  rect.setAttribute('stroke', options.stroke ?? STROKE_SOFT);
  rect.setAttribute('stroke-width', '1');
  rect.setAttribute('vector-effect', 'non-scaling-stroke');
  if (options.dashed) rect.setAttribute('stroke-dasharray', '4 4');
  return rect;
}

function drawThirds(g: SVGGElement) {
  g.appendChild(makeLine('33.3333%', '0', '33.3333%', '100%'));
  g.appendChild(makeLine('66.6666%', '0', '66.6666%', '100%'));
  g.appendChild(makeLine('0', '33.3333%', '100%', '33.3333%'));
  g.appendChild(makeLine('0', '66.6666%', '100%', '66.6666%'));
}

function drawGolden(g: SVGGElement) {
  g.appendChild(makeLine('38.2%', '0', '38.2%', '100%'));
  g.appendChild(makeLine('61.8%', '0', '61.8%', '100%'));
  g.appendChild(makeLine('0', '38.2%', '100%', '38.2%'));
  g.appendChild(makeLine('0', '61.8%', '100%', '61.8%'));
}

function drawCenter(g: SVGGElement) {
  g.appendChild(makeLine('50%', '0', '50%', '100%'));
  g.appendChild(makeLine('0', '50%', '100%', '50%'));
  // title-safe (90% inset) and action-safe (95% inset) borrowed from broadcast.
  g.appendChild(makeRect('5%', '5%', '90%', '90%', { stroke: STROKE_SOFT, dashed: true }));
  g.appendChild(makeRect('10%', '10%', '80%', '80%', { stroke: STROKE_SOFT, dashed: true }));
}

function drawColumnar(g: SVGGElement) {
  // Default to a 12-column web grid with 16px gutters, full viewport width.
  const columns = 12;
  const gutter = 16;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const totalGutter = gutter * (columns - 1);
  const columnWidth = Math.max(0, (viewportWidth - totalGutter) / columns);

  for (let i = 0; i < columns; i++) {
    const x = i * (columnWidth + gutter);
    g.appendChild(
      makeRect(x, 0, columnWidth, viewportHeight, {
        fill: FILL_SOFT,
        stroke: ACCENT,
      }),
    );
  }
}
