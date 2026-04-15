/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        'bg-lift': 'var(--bg-lift)',
        'bg-panel': 'var(--bg-panel)',
        border: 'var(--border)',
        'border-hi': 'var(--border-hi)',
        fg: 'var(--fg)',
        'fg-dim': 'var(--fg-dim)',
        'fg-mute': 'var(--fg-mute)',
        accent: 'var(--accent)',
        'accent-dim': 'var(--accent-dim)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      letterSpacing: {
        'wide-mono': '0.15em',
      },
    },
  },
  plugins: [],
};
