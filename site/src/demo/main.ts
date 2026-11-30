import {
  computeHistogram,
  drawHistogram,
  type HistogramMode,
  type HistogramScale,
} from '@ext/scopes/histogram';
import { drawWaveform, type WaveformMode } from '@ext/scopes/waveform';
import { drawVectorscope } from '@ext/scopes/vectorscope';
import { setActiveGrid } from '@ext/grids/render';
import type { GridKind } from '@ext/messaging/protocol';
import { hexToRgb, onColor } from './color';
import { createLeaders } from './leaders';
import { createScene } from './scene';

type CaptureState = 'idle' | 'running';

// NOTE: the longest CSS transition on the page (specimens, 450ms) plus slack.
const SETTLE_MS = 700;

const root = document.documentElement;
const dock = document.getElementById('dock');

if (dock) start(dock);

function start(dock: HTMLElement) {
  const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const canvases = {
    histogram: byId<HTMLCanvasElement>('scope-histogram'),
    waveform: byId<HTMLCanvasElement>('scope-waveform'),
    vectorscope: byId<HTMLCanvasElement>('scope-vectorscope'),
  };
  const layer = (name: string) => dock.querySelector<HTMLElement>(`[data-layer="${name}"]`)!;
  const leaders = createLeaders({
    histogram: layer('histogram'),
    waveform: layer('waveform'),
    vectorscope: layer('vectorscope'),
  });
  const scene = createScene([...document.querySelectorAll('[data-scene]')]);

  let state: CaptureState = 'idle';
  let histogramMode: HistogramMode = 'overlay';
  let waveformMode: WaveformMode = 'luma';
  let scale: HistogramScale = 'log';
  let collapsed = false;
  let geometryStale = true;
  let dirtyUntil = 0;
  let raf = 0;
  let frameSize = '';
  let tabPicked = false;

  const shown = (canvas: HTMLCanvasElement) => canvas.clientWidth > 0 && canvas.clientHeight > 0;
  const insideDock = (event: Event) => event.target instanceof Node && dock.contains(event.target);

  function pressOnly(group: Element, pressed: Element) {
    for (const button of group.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button === pressed));
    }
  }

  // Keeps redrawing for `ms` more, so a transition is followed to its end.
  function markDirty(ms = 0) {
    dirtyUntil = Math.max(dirtyUntil, performance.now() + ms);
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function invalidate(ms = 0) {
    geometryStale = true;
    markDirty(ms);
  }

  function tick(now: number) {
    raf = 0;
    // PERF: a collapsed dock has nothing on screen to redraw.
    if (state === 'running' && !collapsed) {
      if (geometryStale) {
        scene.collect();
        leaders.scan();
        geometryStale = false;
      }
      const region = dock.getBoundingClientRect().top;
      followSection(region);
      // PERF: the narrow-screen grids tab shows no scope, so nothing would read the frame.
      const frame = Object.values(canvases).some(shown) ? scene.paint(region) : null;
      if (frame) {
        render(frame);
        leaders.update(region, { histogram: histogramMode, waveform: waveformMode });
      }
    }
    // WARNING: work inside the tick can call markDirty; scheduling again here would fork the loop.
    if (!raf && now < dirtyUntil) raf = requestAnimationFrame(tick);
  }

  function render(frame: ImageData) {
    // PERF: on narrow screens only one pane is laid out; skip the others' analysis.
    if (shown(canvases.histogram)) {
      drawHistogram(canvases.histogram, computeHistogram(frame), { scale, mode: histogramMode });
    }
    if (shown(canvases.waveform)) drawWaveform(canvases.waveform, frame, { mode: waveformMode, scale });
    if (shown(canvases.vectorscope)) drawVectorscope(canvases.vectorscope, frame, { scale });

    const size = `${frame.width}×${frame.height}`;
    if (size !== frameSize) {
      frameSize = size;
      sizeChip.textContent = size;
      sizeChip.hidden = false;
    }
  }

  // --- capture: same states and words as the extension's panel

  const captureButton = byId<HTMLButtonElement>('dock-capture');
  const stateChip = byId('dock-state');
  const sizeChip = byId('dock-size');

  function setState(next: CaptureState) {
    state = next;
    dock.dataset.state = next;
    stateChip.textContent = next;
    captureButton.textContent = next === 'running' ? 'Stop' : 'Start capture';
    if (next === 'idle') {
      for (const canvas of Object.values(canvases)) {
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      }
      leaders.clear();
      sizeChip.hidden = true;
      frameSize = '';
    } else {
      invalidate();
    }
  }

  captureButton.addEventListener('click', () => setState(state === 'running' ? 'idle' : 'running'));

  // --- scope controls

  const scaleButton = byId<HTMLButtonElement>('dock-scale');
  const scaleValue = byId('dock-scale-value');
  scaleButton.addEventListener('click', () => {
    scale = scale === 'log' ? 'linear' : 'log';
    scaleValue.textContent = scale === 'log' ? 'log' : 'lin';
    scaleButton.setAttribute('aria-label', `Scale: ${scale}. Applies to all scopes`);
    markDirty();
  });

  for (const group of dock.querySelectorAll<HTMLElement>('[data-seg]')) {
    group.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-mode]');
      if (!button) return;
      pressOnly(group, button);
      if (group.dataset.seg === 'histogram') histogramMode = button.dataset.mode as HistogramMode;
      else waveformMode = button.dataset.mode as WaveformMode;
      markDirty();
    });
  }

  // --- dock chrome

  const toggle = byId<HTMLButtonElement>('dock-toggle');
  const toggleText = byId('dock-toggle-text');
  const dockBody = byId('dock-body');
  toggle.addEventListener('click', () => {
    collapsed = root.classList.toggle('dock-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggleText.textContent = collapsed ? 'Show scopes' : 'Hide scopes';
    // The collapsed panes sit below the viewport; keep them out of the tab order.
    dockBody.inert = collapsed;
    // The dock slides open, so the region above it keeps shrinking for a moment.
    markDirty(SETTLE_MS);
  });

  const tabs = [...dock.querySelectorAll<HTMLButtonElement>('[data-tab-for]')];
  function showTab(name: string) {
    dock.dataset.tab = name;
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.tabFor === name));
    markDirty();
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      tabPicked = true;
      showTab(tab.dataset.tabFor!);
    });
  }

  const sections = [...document.querySelectorAll<HTMLElement>('[data-scope], section[data-tab]')];
  function followSection(region: number) {
    const mid = region / 2;
    const current = sections.find((section) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= mid && rect.bottom > mid;
    });
    const scope = current?.dataset.scope ?? '';
    // Sections about no single scope still name the pane worth showing on narrow screens.
    const tab = scope || current?.dataset.tab || '';
    if (dock.dataset.focus !== scope) dock.dataset.focus = scope;
    // Once someone picks a tab by hand, stop switching it under them.
    if (tab && !tabPicked && dock.dataset.tab !== tab) showTab(tab);
  }

  new IntersectionObserver(([entry]) => {
    dock.classList.toggle('show-install', !entry.isIntersecting);
  }).observe(byId('hero-action'));

  // --- chart: every patch is a colour input

  const reset = byId('chart-reset');
  const patchInputs = [...document.querySelectorAll<HTMLInputElement>('.patch[data-patch] input')];
  const edited = new Set<HTMLInputElement>();

  function applyPatch(input: HTMLInputElement) {
    const n = input.closest<HTMLElement>('.patch')!.dataset.patch;
    root.style.setProperty(`--p${n}`, input.value);
    root.style.setProperty(`--on-p${n}`, onColor(hexToRgb(input.value)));
    if (input.value === input.defaultValue) edited.delete(input);
    else edited.add(input);
    const hide = edited.size === 0;
    if (reset.hidden !== hide) {
      reset.hidden = hide;
      // The reset button entering or leaving the copy cell is the only thing an edit moves.
      invalidate(150);
    } else {
      markDirty(150);
    }
  }

  for (const input of patchInputs) input.addEventListener('input', () => applyPatch(input));
  reset.addEventListener('click', () => {
    for (const input of patchInputs) {
      input.value = input.defaultValue;
      applyPatch(input);
    }
    patchInputs[0]?.focus();
  });

  // PERF: the dock is not in the frame, so pointer and focus moves inside it change nothing the scopes read.
  const leadOf = (event: Event) => (event.target as Element | null)?.closest?.<HTMLElement>('[data-lead]') ?? null;
  for (const type of ['pointerover', 'focusin'] as const) {
    document.addEventListener(type, (event) => {
      if (insideDock(event)) return;
      leaders.setHot(leadOf(event));
      markDirty();
    });
  }
  for (const type of ['pointerout', 'focusout'] as const) {
    document.addEventListener(type, (event) => {
      if (insideDock(event)) return;
      if (leadOf(event)) leaders.setHot(null);
      markDirty();
    });
  }

  // --- specimens: one state attribute per plate, read by CSS

  for (const group of document.querySelectorAll<HTMLElement>('[data-spec]')) {
    const plate = byId(group.dataset.spec!);
    const caption = plate.querySelector<HTMLElement>('[data-spec-caption]')!;
    group.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button) return;
      if (button.dataset.value) {
        pressOnly(group, button);
        plate.dataset.state = button.dataset.value;
        caption.textContent = button.dataset.caption ?? '';
      } else {
        const on = button.getAttribute('aria-pressed') !== 'true';
        button.setAttribute('aria-pressed', String(on));
        plate.dataset.state = on ? 'on' : 'off';
        caption.textContent = (on ? button.dataset.captionOn : button.dataset.captionOff) ?? '';
      }
      invalidate(SETTLE_MS);
    });
  }

  // --- grids: the extension's renderer over this page

  const overlay = document.getElementById('grid-overlay') as unknown as SVGSVGElement;
  const gridButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-grid]')];
  const gridClear = byId('grid-clear');
  const columnsInput = byId<HTMLInputElement>('grid-columns');
  const colorInput = (kind: GridKind) => dock.querySelector<HTMLInputElement>(`input[data-grid-color="${kind}"]`)!;
  let activeGrid: GridKind | null = null;

  function applyGrid() {
    setActiveGrid(overlay, activeGrid, {
      color: activeGrid ? colorInput(activeGrid).value : '',
      columns: Number(columnsInput.value),
    });
    for (const button of gridButtons) {
      const on = button.dataset.grid === activeGrid;
      button.setAttribute('aria-pressed', String(on));
      button.closest('.grid-row')?.classList.toggle('is-active', on);
    }
    gridClear.hidden = activeGrid === null;
  }

  for (const button of gridButtons) {
    button.addEventListener('click', () => {
      const kind = button.dataset.grid as GridKind;
      activeGrid = activeGrid === kind ? null : kind;
      applyGrid();
    });
  }
  gridClear.addEventListener('click', () => {
    activeGrid = null;
    applyGrid();
  });
  for (const input of dock.querySelectorAll<HTMLInputElement>('input[data-grid-color]')) {
    input.addEventListener('input', () => {
      if (activeGrid === input.dataset.gridColor) applyGrid();
    });
  }
  columnsInput.addEventListener('change', () => {
    const typed = Math.round(Number(columnsInput.value)) || Number(columnsInput.defaultValue);
    columnsInput.value = String(Math.max(Number(columnsInput.min), Math.min(Number(columnsInput.max), typed)));
    if (activeGrid === 'columnar') applyGrid();
  });

  // --- install command

  const copy = byId('copy-command');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(byId('install-command').textContent ?? '');
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy failed. Select the command instead';
    }
    window.setTimeout(() => (copy.textContent = 'Copy'), 2400);
  });

  // --- what makes the frame change

  window.addEventListener('scroll', () => markDirty(), { passive: true });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      // The columnar grid is drawn in pixels, so it has to be redrawn at the new width.
      if (activeGrid === 'columnar') applyGrid();
      invalidate();
    }, 120);
  });
  document.fonts?.ready.then(() => invalidate());
  for (const img of document.querySelectorAll<HTMLImageElement>('[data-scene] img')) {
    if (!img.complete) img.addEventListener('load', () => invalidate(), { once: true });
  }
  document.addEventListener('transitionrun', (event) => {
    if (!insideDock(event)) markDirty(SETTLE_MS);
  });

  setState('running');
}
