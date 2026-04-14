<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    startTabCapture,
    startAnalysisLoop,
    type CaptureSession,
    type FrameInfo,
  } from '@/lib/capture/tab-capture';
  import {
    computeHistogram,
    drawHistogram,
    type HistogramMode,
    type HistogramScale,
  } from '@/lib/scopes/histogram';
  import type { GridKind, PanelToContent } from '@/lib/messaging/protocol';

  type CaptureState = 'idle' | 'starting' | 'running' | 'error';

  let captureState = $state<CaptureState>('idle');
  let inspectedTabId = $state<number | null>(null);
  let captureError = $state<string | null>(null);
  let sourceSize = $state<{ width: number; height: number } | null>(null);
  let histogramMode = $state<HistogramMode>('overlay');
  let histogramScale = $state<HistogramScale>('log');
  let grids = $state<Record<GridKind, boolean>>({
    thirds: false,
    golden: false,
    columnar: false,
    center: false,
  });
  let gridError = $state<string | null>(null);

  let histogramCanvas: HTMLCanvasElement;
  let session: CaptureSession | null = null;
  let stopLoop: (() => void) | null = null;
  let lastFrame: FrameInfo | null = null;

  onMount(() => {
    const id = browser.devtools?.inspectedWindow?.tabId;
    if (typeof id === 'number') inspectedTabId = id;
    window.addEventListener('resize', redrawFromLastFrame);
  });

  onDestroy(() => {
    teardown();
    window.removeEventListener('resize', redrawFromLastFrame);
  });

  function teardown() {
    stopLoop?.();
    stopLoop = null;
    session?.stop();
    session = null;
    lastFrame = null;
  }

  function redrawFromLastFrame() {
    if (!lastFrame || !histogramCanvas) return;
    const hist = computeHistogram(lastFrame.imageData);
    drawHistogram(histogramCanvas, hist, { scale: histogramScale, mode: histogramMode });
  }

  async function startCapture() {
    if (inspectedTabId == null) return;
    captureState = 'starting';
    captureError = null;
    try {
      const streamId = await browser.tabCapture.getMediaStreamId({
        targetTabId: inspectedTabId,
      });
      if (!streamId) throw new Error('getMediaStreamId returned empty');

      session = await startTabCapture(streamId);
      stopLoop = startAnalysisLoop(session.video, {
        maxWidth: 480,
        onFirstFrame: (info) => {
          sourceSize = { width: info.sourceWidth, height: info.sourceHeight };
        },
        onFrame: (info) => {
          lastFrame = info;
          const hist = computeHistogram(info.imageData);
          drawHistogram(histogramCanvas, hist, {
            scale: histogramScale,
            mode: histogramMode,
          });
        },
      });
      captureState = 'running';
    } catch (error) {
      teardown();
      captureState = 'error';
      captureError = error instanceof Error ? error.message : String(error);
      console.error('[scopes] startCapture failed', error);
    }
  }

  function stopCapture() {
    teardown();
    captureState = 'idle';
    captureError = null;
    sourceSize = null;
    const ctx = histogramCanvas?.getContext('2d');
    if (ctx && histogramCanvas) {
      ctx.clearRect(0, 0, histogramCanvas.width, histogramCanvas.height);
    }
  }

  function setHistogramMode(mode: HistogramMode) {
    histogramMode = mode;
    redrawFromLastFrame();
  }

  function toggleScale() {
    histogramScale = histogramScale === 'log' ? 'linear' : 'log';
    redrawFromLastFrame();
  }

  async function sendToContent(message: PanelToContent) {
    if (inspectedTabId == null) throw new Error('no inspected tab');
    await browser.tabs.sendMessage(inspectedTabId, message);
  }

  async function toggleGrid(kind: GridKind) {
    const nextEnabled = !grids[kind];
    grids = { ...grids, [kind]: nextEnabled };
    gridError = null;
    try {
      await sendToContent({ type: 'grid/toggle', kind, enabled: nextEnabled });
    } catch (error) {
      console.error('[scopes] grid toggle failed', error);
      grids = { ...grids, [kind]: !nextEnabled };
      gridError = error instanceof Error ? error.message : String(error);
    }
  }
</script>

<main>
  <header class="toolbar">
    <div class="brand">
      <span class="mark" data-state={captureState}>●</span>
      <span class="name">scopes</span>
    </div>

    <div class="toolbar-group">
      {#if captureState === 'running'}
        <button type="button" class="btn btn-stop" onclick={stopCapture}>Stop</button>
      {:else}
        <button
          type="button"
          class="btn btn-primary"
          disabled={inspectedTabId == null || captureState === 'starting'}
          onclick={startCapture}
        >
          {captureState === 'starting' ? 'Starting…' : 'Start capture'}
        </button>
      {/if}
    </div>

    <div class="toolbar-meta">
      {#if sourceSize}
        <span class="meta-chip">{sourceSize.width}×{sourceSize.height}</span>
      {/if}
      <span class="meta-chip state" data-state={captureState}>{captureState}</span>
    </div>

    <div class="toolbar-spacer"></div>

    <div class="toolbar-meta">
      <span class="meta-label">tab</span>
      <span class="meta-chip">#{inspectedTabId ?? '—'}</span>
    </div>
  </header>

  {#if captureError}
    <div class="error-banner">
      <span class="error-text">{captureError}</span>
      {#if captureError.includes('not been invoked')}
        <span class="error-hint">
          Click <strong>Scopes</strong> in the toolbar (or press <kbd>Alt+S</kbd>), then retry.
        </span>
      {/if}
    </div>
  {/if}

  <div class="scope-row">
    <section class="scope-panel histogram-panel">
      <header class="scope-header">
        <span class="scope-title">histogram</span>
        <div class="scope-controls">
          <button
            type="button"
            class="pill"
            class:active={histogramMode === 'overlay'}
            onclick={() => setHistogramMode('overlay')}
          >
            RGB
          </button>
          <button
            type="button"
            class="pill"
            class:active={histogramMode === 'parade'}
            onclick={() => setHistogramMode('parade')}
          >
            Parade
          </button>
          <button
            type="button"
            class="pill"
            class:active={histogramMode === 'luma'}
            onclick={() => setHistogramMode('luma')}
          >
            Luma
          </button>
          <button type="button" class="pill divider" onclick={toggleScale}>
            {histogramScale === 'log' ? 'log' : 'lin'}
          </button>
        </div>
      </header>
      <div class="scope-body">
        <canvas bind:this={histogramCanvas}></canvas>
        {#if captureState !== 'running'}
          <span class="scope-empty">no signal</span>
        {/if}
      </div>
      <footer class="scope-footer">
        <span class="tick">0</span>
        <span class="tick">25</span>
        <span class="tick">50</span>
        <span class="tick">75</span>
        <span class="tick">100</span>
      </footer>
    </section>

    <section class="scope-panel placeholder">
      <header class="scope-header">
        <span class="scope-title">waveform</span>
        <span class="scope-phase">phase 2</span>
      </header>
      <div class="scope-body">
        <span class="scope-empty">—</span>
      </div>
    </section>

    <section class="scope-panel placeholder">
      <header class="scope-header">
        <span class="scope-title">vectorscope</span>
        <span class="scope-phase">phase 3</span>
      </header>
      <div class="scope-body">
        <span class="scope-empty">—</span>
      </div>
    </section>

    <section class="scope-panel grids-panel">
      <header class="scope-header">
        <span class="scope-title">grids</span>
      </header>
      <div class="grid-toggles">
        <button
          type="button"
          class="pill"
          class:active={grids.thirds}
          onclick={() => toggleGrid('thirds')}
        >
          thirds
        </button>
        <button
          type="button"
          class="pill"
          class:active={grids.golden}
          onclick={() => toggleGrid('golden')}
        >
          golden
        </button>
        <button
          type="button"
          class="pill"
          class:active={grids.columnar}
          onclick={() => toggleGrid('columnar')}
        >
          columnar
        </button>
        <button
          type="button"
          class="pill"
          class:active={grids.center}
          onclick={() => toggleGrid('center')}
        >
          center
        </button>
      </div>
      {#if gridError}
        <p class="grid-error">{gridError}</p>
      {/if}
    </section>
  </div>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--surface-0);
    color: var(--text-primary);
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-1);
    flex-shrink: 0;
    min-height: 38px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 12px;
    letter-spacing: 0.04em;
    color: var(--text-primary);
  }

  .mark {
    font-size: 10px;
    color: var(--text-muted);
    transition: color 120ms;
  }

  .mark[data-state='running'] {
    color: var(--accent);
  }

  .mark[data-state='error'] {
    color: var(--danger);
  }

  .name {
    text-transform: lowercase;
  }

  .toolbar-group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .toolbar-meta {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .toolbar-spacer {
    flex: 1;
  }

  .meta-label {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--text-muted);
  }

  .meta-chip {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    padding: 2px 7px;
    border-radius: 2px;
    background: var(--surface-2);
    color: var(--text-secondary);
    letter-spacing: 0.04em;
  }

  .meta-chip.state {
    text-transform: uppercase;
  }

  .meta-chip.state[data-state='running'] {
    color: var(--accent);
    background: rgba(110, 231, 183, 0.08);
  }

  .meta-chip.state[data-state='error'] {
    color: var(--danger);
  }

  .btn {
    appearance: none;
    background: var(--surface-3);
    border: 1px solid var(--border);
    color: var(--text-primary);
    padding: 5px 12px;
    border-radius: 2px;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    letter-spacing: 0.02em;
    transition: background 120ms, border-color 120ms;
  }

  .btn:hover:not(:disabled) {
    background: #262830;
    border-color: #3a3d44;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-primary {
    color: var(--accent);
    border-color: rgba(110, 231, 183, 0.25);
  }

  .btn-primary:hover:not(:disabled) {
    border-color: rgba(110, 231, 183, 0.5);
  }

  .btn-stop {
    color: var(--danger);
    border-color: rgba(248, 113, 113, 0.3);
  }

  .btn-stop:hover {
    border-color: rgba(248, 113, 113, 0.55);
  }

  .error-banner {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 14px;
    padding: 8px 14px;
    border-bottom: 1px solid rgba(248, 113, 113, 0.35);
    background: rgba(248, 113, 113, 0.06);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 11px;
    color: var(--danger);
  }

  .error-hint {
    color: var(--text-secondary);
    font-family: ui-sans-serif, system-ui, sans-serif;
  }

  .error-hint kbd {
    display: inline-block;
    padding: 1px 5px;
    background: var(--surface-3);
    border: 1px solid var(--border);
    border-radius: 3px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--text-primary);
  }

  .scope-row {
    display: flex;
    flex: 1;
    min-height: 0;
    gap: 1px;
    background: var(--border);
  }

  .scope-panel {
    display: flex;
    flex-direction: column;
    background: var(--surface-1);
    min-width: 0;
  }

  .histogram-panel {
    flex: 1.4;
  }

  .placeholder {
    flex: 1;
  }

  .grids-panel {
    flex: 0.7;
    min-width: 140px;
  }

  .scope-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 12px;
    gap: 8px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    min-height: 28px;
  }

  .scope-title {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--text-muted);
  }

  .scope-phase {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #3a3d44;
  }

  .scope-controls {
    display: flex;
    gap: 2px;
  }

  .pill {
    appearance: none;
    background: transparent;
    border: 1px solid transparent;
    color: var(--text-muted);
    padding: 2px 7px;
    border-radius: 2px;
    font: inherit;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    transition: background 120ms, color 120ms, border-color 120ms;
  }

  .pill:hover {
    color: var(--text-secondary);
    background: var(--surface-3);
  }

  .pill.active {
    color: var(--text-primary);
    background: var(--surface-3);
    border-color: var(--border);
  }

  .pill.divider {
    margin-left: 6px;
    border-left: 1px solid var(--border);
    padding-left: 8px;
    border-radius: 0;
  }

  .scope-body {
    position: relative;
    flex: 1;
    min-height: 0;
    background: #000;
    overflow: hidden;
  }

  .scope-body canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .scope-empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.14em;
    color: #3a3d44;
    pointer-events: none;
  }

  .scope-footer {
    display: flex;
    justify-content: space-between;
    padding: 3px 12px 5px;
    background: var(--surface-1);
  }

  .tick {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 8px;
    color: #3a3d44;
    letter-spacing: 0.08em;
  }

  .grid-toggles {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
  }

  .grid-toggles .pill {
    text-align: left;
    padding: 5px 10px;
  }

  .grid-error {
    margin: 6px 12px 10px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--danger);
    word-break: break-word;
  }
</style>
