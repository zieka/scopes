const HOST_ID = 'scopes-overlay-host';

export interface OverlayHandles {
  shadow: ShadowRoot;
  gridLayer: SVGSVGElement;
  scopeLayer: HTMLElement;
}

export function mountOverlay(): OverlayHandles | null {
  const existing = document.getElementById(HOST_ID);
  if (existing?.shadowRoot) {
    const shadow = existing.shadowRoot;
    return {
      shadow,
      gridLayer: shadow.querySelector('svg.grid') as SVGSVGElement,
      scopeLayer: shadow.querySelector('.scope-layer') as HTMLElement,
    };
  }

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
      .layer { position: absolute; inset: 0; pointer-events: none; }
      svg.grid { width: 100%; height: 100%; }
    </style>
    <svg class="layer grid" xmlns="http://www.w3.org/2000/svg"></svg>
    <div class="layer scope-layer"></div>
  `;

  (document.documentElement || document.body).appendChild(host);

  return {
    shadow,
    gridLayer: shadow.querySelector('svg.grid') as SVGSVGElement,
    scopeLayer: shadow.querySelector('.scope-layer') as HTMLElement,
  };
}
