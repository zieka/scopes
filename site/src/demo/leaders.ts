import type { HistogramMode } from '@ext/scopes/histogram';
import { luma709 } from '@ext/scopes/image';
import { rgbToYcbcr } from '@ext/scopes/vectorscope';
import type { WaveformMode } from '@ext/scopes/waveform';
import { parseCssColor, type RGB } from './color';
import { isScope, type Scope } from './panes';

interface Lead {
  el: HTMLElement;
  label: string;
  // Scopes that label this element even when it is not hot.
  scopes: ReadonlySet<Scope>;
  cs: CSSStyleDeclaration;
}

interface VectorMark {
  x: number;
  y: number;
  label: string;
  color: string;
  isHot: boolean;
}

interface Placement {
  isHot: boolean;
  // Waveform: the trace is too near the top for a label above it.
  low?: boolean;
  // Vectorscope: where the label sits relative to its marker.
  dx?: number;
  dy?: number;
}

const CHANNEL_COLORS = ['#ff6b6b', '#5ae682', '#7fa2ff'];
const NEUTRAL = '#e7e8ea';
// Below this chroma a colour sits on the vectorscope's centre and a label would only add clutter.
const MIN_CHROMA = 4;

// Vectorscope label slots in try order: straight out from the centre, swung to either side, then inward.
const TURNS = [0, 0.85, -0.85, 1.7, -1.7, Math.PI];
const REACHES = [15, 24, 33];
const MARKER_HALF = 7;
const LABEL_HALF_H = 7;

export interface Leaders {
  /** Re-reads which elements carry a lead. Call after the DOM changes. */
  scan(): void;
  update(regionHeight: number, modes: { histogram: HistogramMode; waveform: WaveformMode }): void;
  setHot(el: HTMLElement | null): void;
  clear(): void;
}

/** Labels over the scope canvases, tying each trace to the page element that made it. */
export function createLeaders(layers: Record<Scope, HTMLElement>): Leaders {
  let leads: Lead[] = [];
  let hot: HTMLElement | null = null;
  let vectorMarks: VectorMark[] = [];
  const pools: Record<Scope, HTMLElement[]> = { histogram: [], waveform: [], vectorscope: [] };
  const used: Record<Scope, number> = { histogram: 0, waveform: 0, vectorscope: 0 };

  function place(scope: Scope, x: number, y: number, label: string, color: string, at: Placement) {
    const pool = pools[scope];
    let node = pool[used[scope]];
    if (!node) {
      node = document.createElement('span');
      node.className = `lead lead-${scope}`;
      node.append(document.createElement('i'), document.createElement('b'));
      layers[scope].append(node);
      pool.push(node);
    }
    used[scope]++;
    node.hidden = false;
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    node.style.setProperty('--lead-c', color);
    node.classList.toggle('is-hot', at.isHot);
    node.classList.toggle('is-low', at.low === true);
    if (at.dx !== undefined && at.dy !== undefined) {
      node.style.setProperty('--lx', `${at.dx.toFixed(1)}px`);
      node.style.setProperty('--ly', `${at.dy.toFixed(1)}px`);
    }
    const text = node.lastElementChild!;
    if (text.textContent !== label) text.textContent = label;
  }

  function placeHistogram(rgb: RGB, lead: Lead, mode: HistogramMode, isHot: boolean) {
    const layer = layers.histogram;
    const w = layer.clientWidth;
    if (!w) return;
    if (mode === 'luma') {
      place('histogram', (luma709(...rgb) / 255) * w, 0, lead.label, NEUTRAL, { isHot });
      return;
    }
    const neutral = rgb[0] === rgb[1] && rgb[1] === rgb[2];
    if (mode === 'overlay' && neutral) {
      place('histogram', (rgb[0] / 255) * w, 0, lead.label, NEUTRAL, { isHot });
      return;
    }
    const slice = Math.floor(w / 3);
    rgb.forEach((value, channel) => {
      const x = mode === 'parade' ? slice * channel + (value / 255) * slice : (value / 255) * w;
      place('histogram', x, 0, lead.label, CHANNEL_COLORS[channel], { isHot });
    });
  }

  function placeWaveform(rgb: RGB, lead: Lead, rect: DOMRect, vw: number, mode: WaveformMode, isHot: boolean) {
    const layer = layers.waveform;
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    // NOTE: parade splits the frame into three; a single x position would point at the wrong channel.
    if (!w || mode === 'parade') return;
    const x = Math.min(1, Math.max(0, (rect.left + rect.width / 2) / vw)) * w;
    const y = ((255 - luma709(...rgb) + 0.5) / 256) * h;
    place('waveform', x, y, lead.label, NEUTRAL, { isHot, low: y < 24 });
  }

  function markVectorscope(rgb: RGB, lead: Lead, isHot: boolean) {
    const layer = layers.vectorscope;
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    if (!w) return;
    const { cb, cr } = rgbToYcbcr(...rgb);
    if (!isHot && Math.hypot(cb, cr) < MIN_CHROMA) return;
    const plot = Math.min(w, h);
    vectorMarks.push({
      x: (w - plot) / 2 + ((cb + 128) / 255) * plot,
      y: (h - plot) / 2 + ((127 - cr) / 255) * plot,
      label: lead.label,
      color: `rgb(${rgb.join(',')})`,
      isHot,
    });
  }

  // Each label takes the first slot that overlaps no marker and no other label.
  function layoutVectorscope() {
    const layer = layers.vectorscope;
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    const placed: Array<{ x: number; y: number; halfW: number }> = [];
    // The hot lead picks first, so its label gets the clearest slot.
    const order = [...vectorMarks].sort((a, b) => Number(b.isHot) - Number(a.isHot));

    for (const mark of order) {
      const halfW = 4 + mark.label.length * 3.2;
      const out = Math.atan2(mark.y - h / 2, mark.x - w / 2);
      let best: { dx: number; dy: number } | null = null;

      search: for (const reach of REACHES) {
        for (const turn of TURNS) {
          const dx = Math.cos(out + turn) * (reach + halfW - 6);
          const dy = Math.sin(out + turn) * reach;
          const x = mark.x + dx;
          const y = mark.y + dy;
          if (x - halfW < 0 || x + halfW > w || y - LABEL_HALF_H < 0 || y + LABEL_HALF_H > h) continue;
          const onMarker = vectorMarks.some(
            (m) => m !== mark && Math.abs(x - m.x) < halfW + MARKER_HALF && Math.abs(y - m.y) < LABEL_HALF_H + MARKER_HALF,
          );
          const onLabel = placed.some(
            (p) => Math.abs(x - p.x) < halfW + p.halfW + 1 && Math.abs(y - p.y) < LABEL_HALF_H * 2,
          );
          if (onMarker || onLabel) continue;
          best = { dx, dy };
          break search;
        }
      }

      best ??= { dx: Math.cos(out) * (REACHES[0] + halfW - 6), dy: Math.sin(out) * REACHES[0] };
      placed.push({ x: mark.x + best.dx, y: mark.y + best.dy, halfW });
      place('vectorscope', mark.x, mark.y, mark.label, mark.color, { isHot: mark.isHot, ...best });
    }
  }

  function hideUnused() {
    for (const scope of Object.keys(pools) as Scope[]) {
      for (let i = used[scope]; i < pools[scope].length; i++) pools[scope][i].hidden = true;
    }
  }

  return {
    scan() {
      leads = [...document.querySelectorAll<HTMLElement>('[data-lead]')].map((el) => ({
        el,
        label: el.dataset.lead ?? '',
        scopes: new Set((el.dataset.leadIn ?? '').split(' ').filter(isScope)),
        cs: getComputedStyle(el),
      }));
    },

    update(regionHeight, modes) {
      used.histogram = used.waveform = used.vectorscope = 0;
      vectorMarks = [];
      const vw = document.documentElement.clientWidth;
      let hotVisible = false;
      for (const lead of leads) {
        const rect = lead.el.getBoundingClientRect();
        if (rect.width === 0 || rect.bottom <= 0 || rect.top >= regionHeight) continue;
        const rgb = parseCssColor(lead.cs.backgroundColor);
        if (!rgb) continue;
        const isHot = lead.el === hot;
        hotVisible ||= isHot;
        if (isHot || lead.scopes.has('histogram')) placeHistogram(rgb, lead, modes.histogram, isHot);
        if (isHot || lead.scopes.has('waveform')) placeWaveform(rgb, lead, rect, vw, modes.waveform, isHot);
        if (isHot || lead.scopes.has('vectorscope')) markVectorscope(rgb, lead, isHot);
      }
      layoutVectorscope();
      hideUnused();
      for (const layer of Object.values(layers)) layer.classList.toggle('has-hot', hotVisible);
    },

    setHot(el) {
      hot = el;
    },

    clear() {
      used.histogram = used.waveform = used.vectorscope = 0;
      hideUnused();
    },
  };
}
