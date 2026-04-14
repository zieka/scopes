<script lang="ts">
  import { onMount } from 'svelte';

  let captureState = $state<'idle' | 'starting' | 'running' | 'error'>('idle');
  let inspectedTabId = $state<number | null>(null);

  onMount(() => {
    const id = browser.devtools?.inspectedWindow?.tabId;
    if (typeof id === 'number') {
      inspectedTabId = id;
    }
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

  <div class="columns">
    <section class="panel">
      <h2>Histogram</h2>
      <p class="muted">Capture pipeline not wired yet — this is a scaffold.</p>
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
    grid-template-columns: minmax(240px, 1fr) minmax(240px, 1fr);
    gap: 12px;
    flex: 1;
    min-height: 0;
  }

  .panel {
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 12px 14px;
    overflow: auto;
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

  footer {
    padding-top: 8px;
    border-top: 1px solid var(--border);
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 10px;
    color: var(--text-muted);
  }
</style>
