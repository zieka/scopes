import { mountOverlay } from '@/lib/overlay/mount';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    console.log('[scopes] content script mounted', location.href);
    mountOverlay();
  },
});
