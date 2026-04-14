<script lang="ts">
  import { onMount } from 'svelte';

  let captureState = $state<'idle' | 'starting' | 'running' | 'error'>('idle');
  let activeTabId = $state<number | null>(null);

  onMount(async () => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    activeTabId = tab?.id ?? null;
    captureState = 'idle';
  });
</script>

<main>
  <header>
    <div class="brand">
      <span class="mark">●</span>
      <span class="name">scopes</span>
    </div>
    <span class="state" data-state={captureState}>{captureState}</span>
  </header>

  <section class="panel">
    <h2>Histogram</h2>
    <p class="muted">Capture pipeline not wired yet — this is a scaffold.</p>
  </section>

  <section class="panel">
    <h2>Grids</h2>
    <p class="muted">Rule of thirds, golden ratio, columnar, center cross.</p>
  </section>

  <footer>
    <span class="muted">tab #{activeTabId ?? '—'}</span>
  </footer>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 12px 14px;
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

  .panel {
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 10px 12px;
  }

  .panel h2 {
    margin: 0 0 6px;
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

  footer {
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid var(--border);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--text-muted);
  }
</style>
