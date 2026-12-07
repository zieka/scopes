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
  import { drawWaveform, type WaveformMode } from '@/lib/scopes/waveform';
  import { drawVectorscope } from '@/lib/scopes/vectorscope';
  import { computeReadings, type FrameMeta } from '@/lib/scopes/readings';
  import { copyText } from '@/lib/clipboard/copy-text';
  import type { GridKind, PageInfo, PanelToContent } from '@/lib/messaging/protocol';

  type CaptureState = 'idle' | 'starting' | 'running' | 'error';

  const PAGE_INFO_TIMEOUT_MS = 500;
  const COPIED_LABEL_MS = 1500;

  let captureState = $state<CaptureState>('idle');
  let inspectedTabId = $state<number | null>(null);
  let captureError = $state<string | null>(null);
  let sourceSize = $state<{ width: number; height: number } | null>(null);
  let histogramMode = $state<HistogramMode>('overlay');
  let scopeScale = $state<HistogramScale>('log');
  let waveformMode = $state<WaveformMode>('luma');
  let activeGrid = $state<GridKind | null>(null);
  let gridColors = $state<Record<GridKind, string>>({
    thirds: '#ff3b3b',
    golden: '#ff3b3b',
    columnar: '#ff3b3b',
    center: '#ff3b3b',
  });
  let columnCount = $state(12);
  let gridError = $state<string | null>(null);
  let copied = $state(false);
  let manualJson = $state<string | null>(null);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  let histogramCanvas: HTMLCanvasElement;
  let waveformCanvas: HTMLCanvasElement;
  let vectorscopeCanvas: HTMLCanvasElement;
  let session: CaptureSession | null = null;
  let stopLoop: (() => void) | null = null;
  let lastFrame: FrameInfo | null = null;

  onMount(() => {
    const id = browser.devtools?.inspectedWindow?.tabId;
    if (typeof id === 'number') inspectedTabId = id;
    window.addEventListener('resize', redrawFromLastFrame);
    // Page-level lifecycle hooks are critical here: Svelte's onDestroy fires
    // on component unmount, which is not reliably called when DevTools is
    // closed. Without these, the MediaStream tracks can outlive the panel
    // page and the browser tries to deliver frames to a dead context —
    // which has crashed Arc in practice.
    window.addEventListener('pagehide', forceTeardown);
    window.addEventListener('beforeunload', forceTeardown);
  });

  onDestroy(() => {
    forceTeardown();
    window.removeEventListener('resize', redrawFromLastFrame);
    window.removeEventListener('pagehide', forceTeardown);
    window.removeEventListener('beforeunload', forceTeardown);
  });

  function forceTeardown() {
    try {
      teardown();
    } catch (error) {
      console.error('[scopes] teardown error', error);
    }
  }

  function teardown() {
    try {
      stopLoop?.();
    } catch (error) {
      console.error('[scopes] stopLoop error', error);
    }
    stopLoop = null;
    if (session) {
      try {
        session.stream.getTracks().forEach((track) => track.stop());
      } catch (error) {
        console.error('[scopes] track stop error', error);
      }
      try {
        session.video.srcObject = null;
        session.video.pause();
      } catch {
        // ignore
      }
      session = null;
    }
    lastFrame = null;
  }

  function renderScopes(info: FrameInfo) {
    if (histogramCanvas) {
      const hist = computeHistogram(info.imageData);
      drawHistogram(histogramCanvas, hist, {
        scale: scopeScale,
        mode: histogramMode,
      });
    }
    if (waveformCanvas) {
      drawWaveform(waveformCanvas, info.imageData, {
        mode: waveformMode,
        scale: scopeScale,
      });
    }
    if (vectorscopeCanvas) {
      drawVectorscope(vectorscopeCanvas, info.imageData, {
        scale: scopeScale,
      });
    }
  }

  function redrawFromLastFrame() {
    if (!lastFrame) return;
    renderScopes(lastFrame);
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

      const capture = await startTabCapture(streamId);
      session = capture;
      // NOTE: fires when the stream ends on its own (tab crash), not on our own stop. Without it the panel
      // stays "running" and Copy keeps returning the last frame.
      capture.stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (session !== capture) return;
        stopCapture();
        captureState = 'error';
        captureError = 'Capture ended: the tab stopped sending frames. Start capture again.';
      });
      stopLoop = startAnalysisLoop(capture.video, {
        onFirstFrame: (info) => {
          sourceSize = { width: info.sourceWidth, height: info.sourceHeight };
        },
        onFrame: (info) => {
          lastFrame = info;
          renderScopes(info);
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

  function clearCanvas(canvas: HTMLCanvasElement | undefined | null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function stopCapture() {
    teardown();
    captureState = 'idle';
    captureError = null;
    sourceSize = null;
    resetCopy();
    clearCanvas(histogramCanvas);
    clearCanvas(waveformCanvas);
    clearCanvas(vectorscopeCanvas);
  }

  function setHistogramMode(mode: HistogramMode) {
    histogramMode = mode;
    redrawFromLastFrame();
  }

  function setWaveformMode(mode: WaveformMode) {
    waveformMode = mode;
    redrawFromLastFrame();
  }

  function toggleScale() {
    scopeScale = scopeScale === 'log' ? 'linear' : 'log';
    redrawFromLastFrame();
  }

  function resetCopy() {
    clearTimeout(copiedTimer);
    copied = false;
    manualJson = null;
  }

  async function getPageInfo(): Promise<PageInfo | null> {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), PAGE_INFO_TIMEOUT_MS));
    try {
      const info = (await Promise.race([sendToContent({ type: 'page/info' }), timeout])) as
        | Partial<PageInfo>
        | null
        | undefined;
      // NOTE: a tab whose listener ignores this message answers with nothing.
      return typeof info?.url === 'string' ? (info as PageInfo) : null;
    } catch {
      // No content script (chrome://, a tab older than the extension). Readings still copy.
      return null;
    }
  }

  async function copyReadings() {
    const frame = lastFrame;
    const capture = session;
    if (!frame) return;
    const page = await getPageInfo();
    // Stop can land during either wait; a stopped or restarted capture must not copy or show copy state.
    if (session !== capture) return;
    const meta: FrameMeta = {
      url: page?.url ?? null,
      title: page?.title ?? null,
      source: [frame.sourceWidth, frame.sourceHeight],
      scroll: page?.scroll ?? null,
      ageMs: Math.round(performance.now() - frame.capturedAt),
    };
    const json = JSON.stringify(computeReadings(frame.imageData, meta));
    const wrote = await copyText(json);
    if (session !== capture) return;
    resetCopy();
    if (wrote) {
      copied = true;
      copiedTimer = setTimeout(resetCopy, COPIED_LABEL_MS);
    } else {
      manualJson = json;
    }
  }

  function selectAll(node: HTMLTextAreaElement) {
    node.focus();
    node.select();
  }

  async function sendToContent(message: PanelToContent): Promise<unknown> {
    if (inspectedTabId == null) throw new Error('no inspected tab');
    return browser.tabs.sendMessage(inspectedTabId, message);
  }

  async function applyActiveGrid() {
    gridError = null;
    try {
      await sendToContent({
        type: 'grid/set',
        kind: activeGrid,
        color: activeGrid ? gridColors[activeGrid] : '#ffffff',
        columns: columnCount,
      });
    } catch (error) {
      console.error('[scopes] grid set failed', error);
      gridError = error instanceof Error ? error.message : String(error);
    }
  }

  async function selectGrid(kind: GridKind) {
    activeGrid = activeGrid === kind ? null : kind;
    await applyActiveGrid();
  }

  async function onGridColorChange(kind: GridKind, color: string) {
    gridColors = { ...gridColors, [kind]: color };
    if (activeGrid === kind) {
      await applyActiveGrid();
    }
  }

  async function onColumnCountChange(value: number) {
    const clamped = Math.max(1, Math.min(48, Math.round(value)));
    columnCount = clamped;
    if (activeGrid === 'columnar') {
      await applyActiveGrid();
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
        <button
          type="button"
          class="btn btn-copy"
          title="Copy this frame's scope readings as JSON"
          disabled={!sourceSize}
          onclick={copyReadings}
        >
          <span aria-live="polite">{copied ? 'Copied' : 'Copy readings'}</span>
        </button>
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
      <button
        type="button"
        class="scale-toggle"
        title={`scale: ${scopeScale} — applies to all scopes`}
        onclick={toggleScale}
      >
        <span class="scale-label">scale</span>
        <span class="scale-value">{scopeScale === 'log' ? 'log' : 'lin'}</span>
      </button>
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

  {#if manualJson}
    <div class="copy-fallback">
      <span>Clipboard blocked. Select and copy:</span>
      {#key manualJson}
        <textarea
          class="copy-fallback-json"
          readonly
          rows="2"
          aria-label="Scope readings JSON"
          value={manualJson}
          use:selectAll
        ></textarea>
      {/key}
      <button type="button" class="pill" onclick={resetCopy}>Dismiss</button>
    </div>
  {/if}

  <div class="scope-row">
    <section class="scope-panel histogram-panel">
      <header class="scope-header">
        <span class="scope-title">color histogram</span>
        <div class="scope-controls">
          <div class="segmented" role="group" aria-label="histogram mode">
            <button
              type="button"
              class="segment"
              class:active={histogramMode === 'overlay'}
              onclick={() => setHistogramMode('overlay')}
            >
              RGB
            </button>
            <button
              type="button"
              class="segment"
              class:active={histogramMode === 'parade'}
              onclick={() => setHistogramMode('parade')}
            >
              Parade
            </button>
            <button
              type="button"
              class="segment"
              class:active={histogramMode === 'luma'}
              onclick={() => setHistogramMode('luma')}
            >
              Luma
            </button>
          </div>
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

    <section class="scope-panel waveform-panel">
      <header class="scope-header">
        <span class="scope-title">waveform</span>
        <div class="scope-controls">
          <div class="segmented" role="group" aria-label="waveform mode">
            <button
              type="button"
              class="segment"
              class:active={waveformMode === 'luma'}
              onclick={() => setWaveformMode('luma')}
            >
              Luma
            </button>
            <button
              type="button"
              class="segment"
              class:active={waveformMode === 'parade'}
              onclick={() => setWaveformMode('parade')}
            >
              Parade
            </button>
            <button
              type="button"
              class="segment"
              class:active={waveformMode === 'rgb'}
              onclick={() => setWaveformMode('rgb')}
            >
              RGB
            </button>
          </div>
        </div>
      </header>
      <div class="scope-body">
        <canvas bind:this={waveformCanvas}></canvas>
        {#if captureState !== 'running'}
          <span class="scope-empty">no signal</span>
        {/if}
      </div>
      <footer class="scope-footer">
        <span class="tick">L</span>
        <span class="tick">·</span>
        <span class="tick">C</span>
        <span class="tick">·</span>
        <span class="tick">R</span>
      </footer>
    </section>

    <section class="scope-panel vectorscope-panel">
      <header class="scope-header">
        <span class="scope-title">vectorscope</span>
        <span class="scope-mode-hint">BT.709</span>
      </header>
      <div class="scope-body vectorscope-body">
        <canvas bind:this={vectorscopeCanvas}></canvas>
        {#if captureState !== 'running'}
          <span class="scope-empty">no signal</span>
        {/if}
      </div>
    </section>

    <section class="scope-panel grids-panel">
      <header class="scope-header">
        <span class="scope-title">grids</span>
        {#if activeGrid}
          <button type="button" class="pill clear-pill" onclick={() => selectGrid(activeGrid!)}>
            clear
          </button>
        {/if}
      </header>
      <ul class="grid-list">
        {#each ['thirds', 'golden', 'columnar', 'center'] as const as kind}
          <li class="grid-row" class:active={activeGrid === kind}>
            <button
              type="button"
              class="grid-name"
              onclick={() => selectGrid(kind)}
            >
              <span class="grid-indicator" aria-hidden="true"></span>
              <span class="grid-label">{kind}</span>
            </button>
            <label class="grid-swatch" title="color">
              <input
                type="color"
                value={gridColors[kind]}
                onchange={(e) => onGridColorChange(kind, (e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            {#if kind === 'columnar'}
              <label class="grid-extra" title="columns">
                <input
                  type="number"
                  min="1"
                  max="48"
                  step="1"
                  value={columnCount}
                  onchange={(e) => onColumnCountChange(Number((e.currentTarget as HTMLInputElement).value))}
                />
              </label>
            {/if}
          </li>
        {/each}
      </ul>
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

  /* Min width so the toolbar does not shift when the label flips to "Copied". */
  .btn-copy {
    min-width: 9.5em;
  }

  .copy-fallback {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    font-size: 11px;
    color: var(--text-secondary);
  }

  .copy-fallback-json {
    flex: 1;
    min-width: 0;
    resize: none;
    padding: 4px 6px;
    background: var(--surface-0);
    border: 1px solid var(--border);
    border-radius: 2px;
    color: var(--text-primary);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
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
    flex: 1.3;
  }

  .waveform-panel {
    flex: 1.3;
  }

  .vectorscope-panel {
    flex: 1;
  }

  .vectorscope-body {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .scope-mode-hint {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #3a3d44;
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

  .scope-controls {
    display: flex;
    align-items: center;
    gap: 10px;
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

  /* Segmented control for the histogram mode switcher. */
  .segmented {
    display: inline-flex;
    background: var(--surface-0);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 1px;
  }

  .segment {
    appearance: none;
    background: transparent;
    border: none;
    color: var(--text-muted);
    padding: 2px 9px;
    font: inherit;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    border-radius: 2px;
    transition: background 120ms, color 120ms;
  }

  .segment:hover:not(.active) {
    color: var(--text-secondary);
  }

  .segment.active {
    background: var(--surface-3);
    color: var(--text-primary);
  }

  /* Global scale toggle — lives in the toolbar because the scale applies
     to every scope, not just the histogram. Label + value, no button
     chrome, so it reads as a readout, not a fourth mode. */
  .scale-toggle {
    appearance: none;
    background: transparent;
    border: none;
    padding: 0 0 0 2px;
    margin-left: 2px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font: inherit;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }

  .scale-label {
    color: var(--text-muted);
  }

  .scale-value {
    color: var(--text-secondary);
    min-width: 20px;
    text-align: left;
    transition: color 120ms;
  }

  .scale-toggle:hover .scale-value {
    color: var(--text-primary);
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

  .grids-panel {
    flex: 0.9;
    min-width: 200px;
  }

  .clear-pill {
    margin-left: auto;
  }

  .grid-list {
    list-style: none;
    margin: 0;
    padding: 8px 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .grid-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: 3px;
    border: 1px solid transparent;
    transition: background 120ms, border-color 120ms;
  }

  .grid-row:hover {
    background: var(--surface-2);
  }

  .grid-row.active {
    background: rgba(110, 231, 183, 0.08);
    border-color: rgba(110, 231, 183, 0.28);
  }

  .grid-name {
    appearance: none;
    background: transparent;
    border: none;
    color: var(--text-muted);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    padding: 2px 0;
  }

  .grid-row.active .grid-name {
    color: var(--accent);
  }

  .grid-indicator {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1px solid var(--border);
    background: transparent;
    flex-shrink: 0;
  }

  .grid-row.active .grid-indicator {
    background: var(--accent);
    border-color: var(--accent);
  }

  .grid-swatch {
    position: relative;
    width: 20px;
    height: 20px;
    border-radius: 2px;
    border: 1px solid var(--border);
    overflow: hidden;
    cursor: pointer;
    flex-shrink: 0;
  }

  .grid-swatch input[type='color'] {
    position: absolute;
    inset: -4px;
    width: calc(100% + 8px);
    height: calc(100% + 8px);
    border: none;
    padding: 0;
    background: transparent;
    cursor: pointer;
  }

  .grid-extra {
    flex-shrink: 0;
  }

  .grid-extra input[type='number'] {
    appearance: none;
    width: 42px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text-primary);
    font: inherit;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    padding: 2px 5px;
    border-radius: 2px;
    text-align: right;
  }

  .grid-extra input[type='number']::-webkit-inner-spin-button,
  .grid-extra input[type='number']::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .grid-error {
    margin: 6px 12px 10px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--danger);
    word-break: break-word;
  }
</style>
