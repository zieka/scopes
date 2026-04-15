import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import tailwind from '@astrojs/tailwind';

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
});
