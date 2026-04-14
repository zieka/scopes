import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-svelte'],
  manifest: {
    name: 'Scopes',
    description:
      'Cinematographer-grade visual scopes for web development — histogram, waveform, vectorscope, and composition grids.',
    permissions: ['tabCapture', 'storage', 'activeTab'],
  },
});
