import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwind from '@astrojs/tailwind';
import { normalizePath, transformWithEsbuild } from 'vite';

// Extension source root; the site imports src/lib as `@ext/*` (tsconfig paths).
// NOTE: normalized because Vite ids use forward slashes on every OS.
const EXT_SRC = normalizePath(fileURLToPath(new URL('../src/', import.meta.url)));

// HACK: compiled here because Vite would read the repo-root tsconfig, which extends a file only `wxt prepare` generates.
function extensionSource() {
  return {
    name: 'scopes:extension-source',
    async transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(EXT_SRC) || !file.endsWith('.ts')) return;
      const out = await transformWithEsbuild(code, file, {
        loader: 'ts',
        // WARNING: must be a string; an object makes Vite look the tsconfig up again.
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
    // Extension files go to extensionSource(); /\.js$/ restates Vite's default.
    esbuild: { exclude: [/\.js$/, `${EXT_SRC}**`] },
    server: { fs: { allow: ['..'] } },
  },
});
