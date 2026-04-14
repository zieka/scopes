function openPanel(windowId: number | undefined, source: string) {
  if (windowId == null) {
    console.warn(`[scopes] ${source}: missing windowId`);
    return;
  }
  browser.sidePanel
    .open({ windowId })
    .then(() => console.log(`[scopes] sidePanel.open resolved (${source})`))
    .catch((error) => console.error(`[scopes] sidePanel.open failed (${source})`, error));
}

export default defineBackground(() => {
  console.log('[scopes] background loaded');

  try {
    browser.action.onClicked.addListener((tab) => {
      console.log('[scopes] action clicked', { tabId: tab.id, windowId: tab.windowId });
      openPanel(tab.windowId, 'action.onClicked');
    });
    console.log('[scopes] action.onClicked listener registered');
  } catch (error) {
    console.error('[scopes] failed to register action.onClicked', error);
  }

  try {
    browser.commands.onCommand.addListener((command, tab) => {
      console.log('[scopes] command fired', { command, windowId: tab?.windowId });
      if (command !== 'open-scopes') return;
      openPanel(tab?.windowId, 'commands.onCommand');
    });
    console.log('[scopes] commands.onCommand listener registered');
  } catch (error) {
    console.error('[scopes] failed to register commands.onCommand', error);
  }
});
