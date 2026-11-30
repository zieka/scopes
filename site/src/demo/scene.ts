// Re-renders the visible page into a small canvas so the extension's scope code has a frame to read.
// NOTE: the extension reads tab capture; a web page cannot capture itself without a permission prompt.

type ColorProp =
  | 'backgroundColor'
  | 'borderTopColor'
  | 'borderRightColor'
  | 'borderBottomColor'
  | 'borderLeftColor';

type Item =
  // NOTE: `cs` is the live computed style, so colour edits and transitions show up without re-collecting.
  | { kind: 'rect'; cs: CSSStyleDeclaration; prop: ColorProp; x: number; y: number; w: number; h: number }
  | {
      kind: 'text';
      cs: CSSStyleDeclaration;
      text: string;
      x: number;
      y: number;
      h: number;
      font: string;
      spacing: string;
      stretch: CanvasFontStretch;
    }
  | { kind: 'img'; el: HTMLImageElement; x: number; y: number; w: number; h: number };

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SVG', 'INPUT', 'CANVAS', 'NOSCRIPT', 'TEMPLATE']);
const TRANSPARENT = /^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$|^transparent$/;

// PERF: same cap the extension applies to captured frames before analysis.
export const FRAME_WIDTH = 480;

const STRETCH: Array<[number, CanvasFontStretch]> = [
  [56, 'ultra-condensed'],
  [69, 'extra-condensed'],
  [81, 'condensed'],
  [94, 'semi-condensed'],
  [106, 'normal'],
  [119, 'semi-expanded'],
  [1000, 'expanded'],
];

function stretchKeyword(value: string): CanvasFontStretch {
  const pct = parseFloat(value);
  if (!Number.isFinite(pct)) return 'normal';
  return STRETCH.find(([max]) => pct <= max)![1];
}

export interface Scene {
  /** Rebuilds the display list. Call after anything moves or resizes. */
  collect(): void;
  /** Paints the region of the page above the dock and returns its pixels. */
  paint(regionHeight: number): ImageData | null;
}

/** Null when the browser gives no 2D canvas, so the caller can say the demo is off instead of running blind. */
export function createScene(roots: Element[]): Scene | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const bodyStyle = getComputedStyle(document.body);
  let items: Item[] = [];

  function collectText(node: Text, cs: CSSStyleDeclaration, range: Range, sx: number, sy: number) {
    const source = node.data;
    if (!source.trim()) return;
    const upper = cs.textTransform === 'uppercase';
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const words = /\S+/g;
    let match: RegExpExecArray | null;
    while ((match = words.exec(source))) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = range.getClientRects()[0];
      if (!rect || rect.width === 0) continue;
      items.push({
        kind: 'text',
        cs,
        text: upper ? match[0].toUpperCase() : match[0],
        x: rect.left + sx,
        y: rect.top + sy,
        h: rect.height,
        font,
        spacing: cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
        stretch: stretchKeyword(cs.fontStretch),
      });
    }
  }

  function walk(el: Element, range: Range, sx: number, sy: number) {
    if (SKIP_TAGS.has(el.tagName.toUpperCase())) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const visible = cs.visibility !== 'hidden';
    const rect = el.getBoundingClientRect();

    if (visible && rect.width > 0 && rect.height > 0) {
      const x = rect.left + sx;
      const y = rect.top + sy;
      // WARNING: no transparency filter here. A control that is clear now may be filled once pressed; paint() skips clear ones.
      items.push({ kind: 'rect', cs, prop: 'backgroundColor', x, y, w: rect.width, h: rect.height });
      const top = parseFloat(cs.borderTopWidth);
      const right = parseFloat(cs.borderRightWidth);
      const bottom = parseFloat(cs.borderBottomWidth);
      const left = parseFloat(cs.borderLeftWidth);
      if (top) items.push({ kind: 'rect', cs, prop: 'borderTopColor', x, y, w: rect.width, h: top });
      if (bottom) {
        items.push({ kind: 'rect', cs, prop: 'borderBottomColor', x, y: y + rect.height - bottom, w: rect.width, h: bottom });
      }
      if (left) items.push({ kind: 'rect', cs, prop: 'borderLeftColor', x, y, w: left, h: rect.height });
      if (right) {
        items.push({ kind: 'rect', cs, prop: 'borderRightColor', x: x + rect.width - right, y, w: right, h: rect.height });
      }
      if (el instanceof HTMLImageElement) {
        items.push({ kind: 'img', el, x, y, w: rect.width, h: rect.height });
      }
    }

    for (const child of el.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) walk(child as Element, range, sx, sy);
      else if (child.nodeType === Node.TEXT_NODE && visible) collectText(child as Text, cs, range, sx, sy);
    }
  }

  return {
    collect() {
      items = [];
      const range = document.createRange();
      for (const root of roots) walk(root, range, window.scrollX, window.scrollY);
    },

    paint(regionHeight) {
      if (regionHeight <= 0) return null;
      const vw = document.documentElement.clientWidth;
      const width = Math.min(FRAME_WIDTH, vw);
      const scale = width / vw;
      const height = Math.max(1, Math.round(regionHeight * scale));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const top = window.scrollY;
      const bottom = top + regionHeight;
      ctx.setTransform(scale, 0, 0, scale, -window.scrollX * scale, -top * scale);
      ctx.fillStyle = bodyStyle.backgroundColor;
      ctx.fillRect(window.scrollX, top, vw, regionHeight);
      ctx.textBaseline = 'middle';

      let font = '';
      for (const item of items) {
        if (item.y + item.h < top || item.y > bottom) continue;
        if (item.kind === 'rect') {
          const color = item.cs[item.prop];
          if (TRANSPARENT.test(color)) continue;
          ctx.fillStyle = color;
          ctx.fillRect(item.x, item.y, item.w, item.h);
        } else if (item.kind === 'text') {
          if (item.font !== font) {
            font = item.font;
            ctx.font = font;
          }
          // NOTE: letterSpacing and fontStretch are not in every browser; without them condensed labels paint slightly wide.
          if ('letterSpacing' in ctx) ctx.letterSpacing = item.spacing;
          if ('fontStretch' in ctx) ctx.fontStretch = item.stretch;
          ctx.fillStyle = item.cs.color;
          ctx.fillText(item.text, item.x, item.y + item.h / 2);
        } else if (item.el.complete && item.el.naturalWidth > 0) {
          ctx.drawImage(item.el, item.x, item.y, item.w, item.h);
        }
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return ctx.getImageData(0, 0, width, height);
    },
  };
}
