import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Scopes',
    description:
      'Cinematographer-grade visual scopes for web development — histogram, waveform, vectorscope, and composition grids.',
    permissions: ['tabCapture', 'storage', 'activeTab'],
    action: {
      default_title: 'Enable Scopes on this tab',
    },
    commands: {
      'invoke-scopes': {
        suggested_key: {
          default: 'Alt+S',
          mac: 'Alt+S',
        },
        description: 'Enable Scopes on the current tab',
      },
    },
  },
});
