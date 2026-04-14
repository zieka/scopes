<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { startTabCapture, startMirrorLoop, type CaptureSession } from '@/lib/capture/tab-capture';

  type CaptureState = 'idle' | 'starting' | 'running' | 'error';

  let captureState = $state<CaptureState>('idle');
  let inspectedTabId = $state<number | null>(null);
  let captureError = $state<string | null>(null);
  let frameSize = $state<{ width: number; height: number } | null>(null);

  let mirrorCanvas: HTMLCanvasElement;
  let session: CaptureSession | null = null;
  let stopMirror: (() => void) | null = null;

  onMount(() => {
    const id = browser.devtools?.inspectedWindow?.tabId;
    if (typeof id === 'number') {
      inspectedTabId = id;
    }
  });

  onDestroy(() => {
    teardown();
  });

  function teardown() {
    stopMirror?.();
    stopMirror = null;
    session?.stop();
    session = null;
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
      stopMirror = startMirrorLoop(session.video, mirrorCanvas, (w, h) => {
        frameSize = { width: w, height: h };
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
    frameSize = null;
    const ctx = mirrorCanvas?.getContext('2d');
    if (ctx && mirrorCanvas) ctx.clearRect(0, 0, mirrorCanvas.width, mirrorCanvas.height);
  }
</script>

<main>
  <header>
    <div class="brand">
      <span class="mark">●</span>
      <span class="name">scopes</span>
    </div>
    <span class="state" data-state={captureState}>{captureState}</span>
  </header>

  <div class="columns">
    <section class="panel capture">
      <h2>Capture</h2>
      <div class="control-row">
        {#if captureState === 'running'}
          <button type="button" class="primary stop" onclick={stopCapture}>Stop</button>
        {:else}
          <button
            type="button"
            class="primary"
            disabled={inspectedTabId == null || captureState === 'starting'}
            onclick={startCapture}
          >
            {captureState === 'starting' ? 'Starting…' : 'Start capture'}
          </button>
        {/if}
        {#if frameSize}
          <span class="muted frame-meta">{frameSize.width} × {frameSize.height}</span>
        {/if}
      </div>

      <div class="preview" class:running={captureState === 'running'}>
        <canvas bind:this={mirrorCanvas}></canvas>
        {#if captureState !== 'running'}
          <span class="preview-label">no signal</span>
        {/if}
      </div>

      {#if captureError}
        <p class="error">{captureError}</p>
        {#if captureError.includes('not been invoked')}
          <p class="hint">
            Click the <strong>Scopes</strong> icon in the toolbar (or press <kbd>Alt+S</kbd>),
            then try again. Chrome requires an explicit invocation per tab before tab capture is allowed.
          </p>
        {/if}
      {/if}
    </section>

    <section class="panel">
      <h2>Grids</h2>
      <p class="muted">Rule of thirds, golden ratio, columnar, center cross.</p>
    </section>
  </div>

  <footer>
    <span class="muted">inspected tab #{inspectedTabId ?? '—'}</span>
  </footer>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 12px 16px;
    gap: 14px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--border);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 13px;
    letter-spacing: 0.02em;
  }

  .mark {
    color: var(--accent);
  }

  .name {
    color: var(--text-primary);
  }

  .state {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 3px 8px;
    border-radius: 3px;
    background: var(--surface-2);
    color: var(--text-secondary);
  }

  .state[data-state='running'] {
    color: var(--accent);
    background: var(--surface-3);
  }

  .state[data-state='error'] {
    color: var(--danger);
  }

  .columns {
    display: grid;
    grid-template-columns: minmax(280px, 1.4fr) minmax(240px, 1fr);
    gap: 12px;
    flex: 1;
    min-height: 0;
  }

  .panel {
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 12px 14px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .panel h2 {
    margin: 0 0 8px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-secondary);
  }

  .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 12px;
  }

  .preview {
    position: relative;
    flex: 1;
    min-height: 160px;
    background: #000;
    border: 1px solid var(--border);
    border-radius: 3px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .preview canvas {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .preview.running canvas {
    display: block;
  }

  .preview:not(.running) canvas {
    display: none;
  }

  .preview-label {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--text-muted);
  }

  .frame-meta {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
  }

  .error {
    margin: 8px 0 0;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 11px;
    color: var(--danger);
    word-break: break-word;
  }

  .hint {
    margin: 6px 0 0;
    font-size: 11px;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .hint kbd {
    display: inline-block;
    padding: 1px 5px;
    background: var(--surface-3);
    border: 1px solid var(--border);
    border-radius: 3px;
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--text-primary);
  }

  .hint strong {
    color: var(--text-primary);
  }

  .control-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }

  button.primary {
    appearance: none;
    background: var(--surface-3);
    border: 1px solid var(--border);
    color: var(--text-primary);
    padding: 6px 12px;
    border-radius: 3px;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    letter-spacing: 0.02em;
  }

  button.primary:hover:not(:disabled) {
    background: #262830;
    border-color: #3a3d44;
  }

  button.primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  button.primary.stop {
    color: var(--danger);
  }

  footer {
    padding-top: 8px;
    border-top: 1px solid var(--border);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--text-muted);
  }
</style>
