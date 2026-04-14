export default defineBackground(() => {
  console.log('[scopes] background loaded');

  // Both listeners exist solely to register a user-gesture invocation for the
  // current tab, which unlocks tabCapture under the activeTab permission.
  // They don't need to do anything else — Chrome grants activeTab as a side
  // effect of the user clicking the action or triggering the command.
  browser.action.onClicked.addListener((tab) => {
    console.log('[scopes] action invoked', { tabId: tab.id });
  });

  browser.commands.onCommand.addListener((command, tab) => {
    console.log('[scopes] command invoked', { command, tabId: tab?.id });
  });
});
