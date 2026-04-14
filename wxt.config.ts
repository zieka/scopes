import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Scopes',
    description:
      'Cinematographer-grade visual scopes for web development — histogram, waveform, vectorscope, and composition grids.',
    permissions: ['sidePanel', 'tabCapture', 'storage', 'activeTab'],
    side_panel: {
      default_path: 'sidepanel.html',
    },
    action: {
      default_title: 'Open Scopes',
    },
    commands: {
      'open-scopes': {
        suggested_key: {
          default: 'Alt+S',
          mac: 'Alt+S',
        },
        description: 'Open the Scopes side panel',
      },
    },
  },
});
