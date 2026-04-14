import { mountOverlay } from '@/lib/overlay/mount';
import { renderGrid, renderAllGrids, defaultGridState, type GridState } from '@/lib/grids/render';
import type { PanelToContent } from '@/lib/messaging/protocol';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    console.log('[scopes] content script mounted', location.href);
    const overlay = mountOverlay();
    if (!overlay) return;

    const gridState: GridState = { ...defaultGridState };

    browser.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
      const message = raw as PanelToContent;
      if (message.type === 'grid/toggle') {
        gridState[message.kind] = message.enabled;
        renderGrid(overlay.gridLayer, message.kind, message.enabled);
        sendResponse({ ok: true });
        return false;
      }
      return false;
    });

    // Columnar uses pixel coordinates — redraw on viewport resize.
    window.addEventListener('resize', () => {
      if (gridState.columnar) {
        renderGrid(overlay.gridLayer, 'columnar', true);
      }
    });

    // In case any grid state is recovered later (e.g. stored prefs), expose
    // a quick re-render hook. Not wired to storage yet.
    void renderAllGrids;
  },
});
