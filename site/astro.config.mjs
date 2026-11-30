import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwind from '@astrojs/tailwind';
import { transformWithEsbuild } from 'vite';

// The extension's source, which the landing page imports as `@ext/*` (see tsconfig paths).
const EXT_SRC = fileURLToPath(new URL('../src/', import.meta.url));

/**
 * Compiles extension TypeScript without a tsconfig lookup.
 * HACK: Vite would read the repo-root tsconfig, which extends a file only `wxt prepare` generates.
 */
function extensionSource() {
  return {
    name: 'scopes:extension-source',
    async transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(EXT_SRC) || !file.endsWith('.ts')) return;
      const out = await transformWithEsbuild(code, file, {
        loader: 'ts',
        tsconfigRaw: '{"compilerOptions":{"verbatimModuleSyntax":true}}',
      });
      return { code: out.code, map: out.map };
    },
  };
}

export default defineConfig({
  site: 'https://zieka.github.io',
  base: '/scopes/',
  integrations: [
    starlight({
      title: 'Scopes',
      logo: { src: './src/assets/icon.png' },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/zieka/scopes' },
      ],
      sidebar: [],
      customCss: ['./src/styles/global.css'],
    }),
    tailwind({ applyBaseStyles: false }),
  ],
  vite: {
    plugins: [extensionSource()],
    // Hand those files to the plugin above instead of Vite's own TypeScript step.
    esbuild: { exclude: [/\.js$/, `${EXT_SRC}**`] },
    server: { fs: { allow: ['..'] } },
  },
});
