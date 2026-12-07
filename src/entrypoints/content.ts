import { mountOverlay } from '@/lib/overlay/mount';
import { setActiveGrid, type GridRenderOptions } from '@/lib/grids/render';
import type { GridKind, PageInfo, PanelToContent } from '@/lib/messaging/protocol';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    console.log('[scopes] content script mounted', location.href);
    const overlay = mountOverlay();
    if (!overlay) return;

    let activeKind: GridKind | null = null;
    let activeOptions: GridRenderOptions = { color: '#ffffff', columns: 12 };

    browser.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
      const message = raw as PanelToContent;
      if (message.type === 'grid/set') {
        activeKind = message.kind;
        activeOptions = { color: message.color, columns: message.columns };
        setActiveGrid(overlay.gridLayer, activeKind, activeOptions);
        sendResponse({ ok: true });
        return false;
      }
      if (message.type === 'page/info') {
        const info: PageInfo = {
          url: location.href,
          title: document.title,
          scroll: [Math.round(window.scrollX), Math.round(window.scrollY)],
        };
        sendResponse(info);
        return false;
      }
      return false;
    });

    // Columnar uses pixel coordinates — redraw on viewport resize.
    window.addEventListener('resize', () => {
      if (activeKind === 'columnar') {
        setActiveGrid(overlay.gridLayer, activeKind, activeOptions);
      }
    });
  },
});
