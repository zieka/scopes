const HOST_ID = 'scopes-overlay-host';

export function mountOverlay(): ShadowRoot | null {
  if (document.getElementById(HOST_ID)) return null;

  const host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '2147483647',
  } satisfies Partial<CSSStyleDeclaration>);

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .layer { position: absolute; inset: 0; }
      .grid  { pointer-events: none; }
      .scope {
        position: absolute;
        right: 16px;
        bottom: 16px;
        width: 320px;
        height: 180px;
        background: rgba(10, 10, 11, 0.85);
        border: 1px solid #2a2c31;
        border-radius: 4px;
        color: #9b9da4;
        font: 11px ui-monospace, 'SF Mono', Menlo, monospace;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: auto;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.5);
      }
    </style>
    <svg class="layer grid" xmlns="http://www.w3.org/2000/svg"></svg>
    <div class="scope">scopes overlay — scaffold</div>
  `;

  (document.documentElement || document.body).appendChild(host);
  return shadow;
}
