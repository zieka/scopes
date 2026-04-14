browser.devtools.panels.create(
  'Scopes',
  '/icon/128.png',
  '/devtools-panel.html',
  (panel) => {
    console.log('[scopes] devtools panel registered', panel);
  },
);
