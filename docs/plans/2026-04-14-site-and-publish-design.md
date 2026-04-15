---
date: 2026-04-14
topic: Marketing site + Chrome Web Store publish workflow + README refresh
status: approved
---

# Scopes — marketing site, publish workflow, README

## TL;DR

Three deliverables, one design:

1. **`/site` workspace** — an independent Astro + Starlight project hosting a
   single dark cinema-style landing page at `https://zieka.github.io/scopes/`.
   Starlight is installed and dormant so a future docs section can be added
   with zero migration.
2. **Two GitHub Actions workflows** — one deploys the site to GitHub Pages on
   push to `main` when `site/**` changes; the other is a manual-dispatch
   workflow that builds the extension and publishes it straight to the
   Chrome Web Store via the official API.
3. **README rewrite** — replaces the WXT template stub with a real README:
   what scopes is, the four scopes, install, develop, the site workspace,
   the publish flow, and first-time setup for secrets and Pages.

## Context

Scopes is a WXT + Svelte 5 Chrome extension that puts cinematographer-grade
visual scopes — color histogram, waveform, vectorscope, composition grids —
into a Chrome side panel so web developers can see the page the way a DP
sees a shot. Three scopes are implemented (Phase 1–3 shipped). The repo is
at `zieka/scopes`. The README is still the WXT template. There's no
marketing site and no CI for publishing.

## North star for all copy and visuals

Web development has optimized hard for accessibility and UX metrics and
lost the visual art dimension. A page can pass every a11y audit and still
be visually flat. Scopes brings the instruments cinematographers and
colorists have used for decades to the one surface where the image lives:
your browser. Scopes *inform* judgment — they don't verdict.

No "accessibility," "WCAG," "compliance," or "performance" framing. No
marketing clichés. No emoji. Address the reader as someone who already
cares about the image.

---

## 1. Repo layout

```
scopes/
├── .github/workflows/
│   ├── deploy-site.yml         # NEW — GH Pages deploy
│   └── publish-extension.yml   # NEW — manual CWS publish
├── site/                       # NEW — Astro + Starlight workspace
│   ├── package.json            # own deps, own lockfile
│   ├── astro.config.mjs
│   ├── tsconfig.json
│   ├── public/
│   │   ├── icon/               # copied from extension icons
│   │   └── screenshots/        # placeholder slots
│   └── src/
│       ├── assets/
│       │   └── icon.png
│       ├── pages/
│       │   └── index.astro
│       ├── layouts/
│       │   └── MarketingLayout.astro
│       ├── components/marketing/
│       │   ├── Navbar.astro
│       │   ├── Hero.astro
│       │   ├── Philosophy.astro
│       │   ├── Scopes.astro
│       │   ├── InstallCTA.astro
│       │   └── Footer.astro
│       ├── content/docs/       # EMPTY — reserved for future Starlight
│       ├── content.config.ts   # Starlight content collection, ready
│       └── styles/
│           └── global.css
├── src/                        # extension — untouched
├── public/                     # extension — untouched
├── wxt.config.ts               # untouched
├── package.json                # untouched
└── README.md                   # UPDATED
```

Key decisions:

- `/site` is a **fully independent workspace** with its own `bun.lock` and
  `node_modules`. `cd site && bun install && bun run dev` to work on it.
  The extension's commands are unaffected. A broken Astro dep cannot break
  `bun run dev` for the extension.
- Starlight is installed and configured **from day one** with an empty
  `src/content/docs/` directory. No docs pages means no `/docs/*` routes
  are generated yet. Drop in an `.md` file + a sidebar entry later and the
  docs section lights up. Zero migration work.
- The Pages workflow is path-filtered to `site/**` so editing extension
  code doesn't trigger a redeploy.

Root `.gitignore` additions:
```
site/node_modules
site/.astro
site/dist
```

---

## 2. Site stack & Astro config

### `site/package.json`

```jsonc
{
  "name": "scopes-site",
  "type": "module",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "dev": "astro dev",
    "start": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "astro": "astro"
  },
  "dependencies": {
    "astro": "^6.0.1",
    "@astrojs/starlight": "^0.38.1",
    "@astrojs/tailwind": "^6.0.2",
    "@astrojs/starlight-tailwind": "3",
    "tailwindcss": "3",
    "@fontsource/jetbrains-mono": "^5.2.8",
    "@fontsource/inter": "^5.2.8",
    "sharp": "^0.34.2"
  }
}
```

Versions mirror `get-sidequest` (known-good bun/Astro-6 combo). No React,
no Three.js — we don't need them for a single landing page.

### `site/astro.config.mjs`

```js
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
```

- `site` + `base` together put the deployed URL at
  `https://zieka.github.io/scopes/`.
- Empty `sidebar` + no pages under `src/content/docs/` = Starlight
  generates no routes. Only `index.astro` is output, using its own
  `MarketingLayout.astro` and bypassing Starlight's page chrome.
- `tailwind({ applyBaseStyles: false })` — we manage base styles
  ourselves in `global.css` so Starlight's defaults don't conflict.

### `site/tsconfig.json`

```json
{
  "extends": "astro/tsconfigs/strict"
}
```

---

## 3. Landing page sections & copy

Page order in `src/pages/index.astro`:

### 3.1 Navbar

- Fixed top, transparent over hero.
- Left: "Scopes" wordmark in JetBrains Mono.
- Right: `Scopes` (smooth-scroll to features), `Philosophy`, GitHub icon.
- On scroll past hero: add `backdrop-blur` + 1px bottom border.

### 3.2 Hero

- `min-h-[85vh]`.
- Kicker (mono, uppercase, tracked): `CINEMATOGRAPHER-GRADE SCOPES FOR THE WEB`
- H1 (display, large): **See your page the way a DP sees a shot.**
- Subhead:
  > Histogram, waveform, vectorscope, and composition grids —
  > broadcast-grade instruments for the tab you're staring at.
  > Stop guessing. Start seeing.
- CTAs:
  - Primary: `Install from Chrome Web Store` (placeholder href until listing exists)
  - Secondary: `View source on GitHub` (outline style)
- Below the fold of the hero: the **scope-room mock** — a dark "monitor"
  card showing all four scopes arranged around a screenshot of a real
  webpage. This is the product shot.

### 3.3 Philosophy

One centered paragraph, max-w-2xl, slightly lifted background:

> Web dev has optimized hard for accessibility and UX metrics — and lost
> the visual art dimension. A page can pass every a11y audit and still be
> visually flat. Scopes brings the instruments cinematographers and
> colorists have used for decades to the one surface where the image
> actually lives: your browser.

### 3.4 Scopes feature grid

2×2 on desktop, stacked on mobile. Each card: scope name, one-line
subtitle, ~300×200 screenshot, 3–4 sentence explanation.

- **Color Histogram** — "Where your luminance lives."
- **Waveform Monitor** — "Exposure across the frame, left to right."
- **Vectorscope** — "Hue and saturation as a color wheel."
- **Composition Grids** — "Rule of thirds, safe areas, golden ratio — overlayed on the live page."

### 3.5 Install CTA

Big centered repeat of the Chrome Web Store button plus one line:

> Free. Open source. No tracking. No account.

### 3.6 Footer

Mono, small. `scopes · © 2026 · MIT · github.com/zieka/scopes`. Nothing else.

---

## 4. Visual design language

### Palette (CSS variables in `global.css`)

```css
:root {
  --bg:         #0a0a0b;
  --bg-lift:    #111113;
  --bg-panel:   #17171a;
  --border:     #26262b;
  --border-hi:  #3a3a42;
  --fg:         #f4f4f5;
  --fg-dim:     #a1a1aa;
  --fg-mute:    #52525b;
  --accent:     #7dff9a;  /* waveform green */
  --accent-dim: #2d5a3a;
}
```

The waveform green is the **only** chromatic color on the page. Every
button, link, focus ring, kicker, and scope highlight uses it. No
second accent. One color = discipline = instrument feel.

### Typography

- **Headings / display** — `Inter` 600, tight tracking `-0.02em`.
  Hero H1 size `clamp(3rem, 6vw, 5.5rem)`.
- **Body** — `Inter` 400, `--fg-dim` color, `leading-relaxed`.
- **Mono accents** — `JetBrains Mono` 500, uppercase, tracking `0.15em`.
  Used for kickers, nav, footer, captions, and scope card labels. The
  mono text is what carries the "broadcast monitor" feel.

### Aesthetic details (used sparingly)

1. **Subtle scanlines** on the hero monitor card only — fixed
   pseudo-element, `repeating-linear-gradient` at ~1px, 4% opacity.
   Disabled under `prefers-reduced-motion`.
2. **1px hairline borders everywhere** — `border: 1px solid var(--border)`.
   No soft-card shadow fluff. Corners `rounded-md` max.
3. **Focus rings** — 2px solid `--accent`, no offset.
4. **No gradients** except one: very subtle radial behind the hero H1:
   `radial-gradient(ellipse at center, rgba(125,255,154,0.08), transparent 60%)`.
   Feels like a phosphor tube warming up.
5. **Grain** — optional tiny SVG noise texture on `body::before` at 3%
   opacity. Kills banding on the dark bg. Flag for removal if it fights
   the screenshots.

### Motion

Almost none. Nav blur on scroll. Button hover: border
`var(--border)` → `var(--border-hi)`. Scope cards on hover:
`translateY(-2px)`. That's it. No parallax, no reveal-on-scroll, no
marquees.

### Dark mode only

No toggle. The scope room has no light mode.

---

## 5. GitHub Actions — `deploy-site.yml`

Path: `.github/workflows/deploy-site.yml`

```yaml
name: Deploy site to GitHub Pages

on:
  push:
    branches: [main]
    paths:
      - 'site/**'
      - '.github/workflows/deploy-site.yml'
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: site
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v2

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Build
        run: bun run build
        env:
          ASTRO_TELEMETRY_DISABLED: '1'

      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: site/dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

### Key behaviors

- **Path-filtered** to `site/**` — extension edits don't redeploy the site.
- **`workflow_dispatch` retained** — manual redeploy without a commit.
- **Working directory pinned** via `defaults.run.working-directory: site`.
  Upload path is `site/dist` (relative to repo root, which is what
  `upload-pages-artifact` wants).
- **`--frozen-lockfile`** — CI fails fast if `site/bun.lock` drifts.
- **Concurrency `pages`** — second push cancels the first's queue, not
  in-flight deploy. Prevents half-deploys.

### One-time manual setup

Settings → Pages → Source → **GitHub Actions** (not "Deploy from branch").
Until this is flipped, the first run builds fine but the deploy step
errors out.

---

## 6. GitHub Actions — `publish-extension.yml`

Path: `.github/workflows/publish-extension.yml`

```yaml
name: Publish extension to Chrome Web Store

on:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v2

      - name: Install dependencies
        run: bun install --frozen-lockfile

      - name: Read version from package.json
        id: pkg
        run: echo "version=$(node -p "require('./package.json').version")" >> "$GITHUB_OUTPUT"

      - name: Build & zip extension
        run: bun run zip

      - name: Locate built zip
        id: zip
        run: |
          ZIP=$(ls .output/*-chrome.zip | head -n1)
          echo "path=$ZIP" >> "$GITHUB_OUTPUT"
          echo "Publishing $ZIP (v${{ steps.pkg.outputs.version }})"

      - name: Upload & publish to Chrome Web Store
        uses: mnao305/chrome-extension-upload@v5.0.0
        with:
          file-path: ${{ steps.zip.outputs.path }}
          extension-id: ${{ secrets.CWS_EXTENSION_ID }}
          client-id: ${{ secrets.CWS_CLIENT_ID }}
          client-secret: ${{ secrets.CWS_CLIENT_SECRET }}
          refresh-token: ${{ secrets.CWS_REFRESH_TOKEN }}
          publish: true
```

### End-to-end flow

1. Bump `version` in `package.json` locally, commit, push to `main`.
   WXT reads `package.json` at build time and embeds the version in the
   manifest.
2. Actions → **Publish extension to Chrome Web Store** → Run workflow.
3. CI installs deps, runs `wxt zip` → `.output/scopes-<version>-chrome.zip`,
   uploads the zip to CWS and publishes under the existing listing.
4. CWS rejects if the version was not incremented. That's the safety net
   against re-publishing the same build.

### Required repo secrets

- `CWS_EXTENSION_ID` — the 32-char ID of the listing in the CWS dashboard.
- `CWS_CLIENT_ID` — OAuth client from Google Cloud.
- `CWS_CLIENT_SECRET` — OAuth client secret.
- `CWS_REFRESH_TOKEN` — obtained once via the OAuth dance (documented in
  the README).

### Before first run

1. Create the listing in Chrome Web Store. (The API cannot create
   listings, only update them.) Upload the first zip manually.
2. Populate the four secrets.
3. Future releases are one button.

The workflow file is safe to commit *before* any of this exists — it
just won't succeed until the secrets are in place.

### Explicitly not included

No GitHub Release, no changelog generation, no tag creation. Scoped
exactly to CWS publish.

---

## 7. README rewrite

Full replacement of the current WXT template README. Structure:

- Title + one-line tagline
- Hero screenshot placeholder
- **What it is** — two paragraphs, what + why (north star)
- **The scopes** — bullet list of the four scopes with one-liners
- **Install** — CWS link (placeholder) + from source
- **Develop** — bun prereqs, `dev` / `build` / `zip` / `check`
- **Marketing site** — `/site` workspace, `cd site && bun install`, etc.
- **Publishing a new version** — bump, dispatch, done
- **First-time Chrome Web Store setup** — the five secrets + OAuth recipe
- **One-time Pages setup** — Settings → Pages → GitHub Actions
- **License** — MIT

Tone rules:
- Flat, declarative, technical sentences.
- No "powerful," "modern," "revolutionary."
- No emoji.
- No "AI-generated" giveaways like "✨ Features" headers.
- Line-wrap at ~80 cols.

---

## Implementation order

1. Create `/site` workspace skeleton (package.json, astro.config, tsconfig, gitignore entries).
2. Stub `MarketingLayout.astro` + `global.css` + font imports.
3. Build marketing components top-to-bottom: `Navbar`, `Hero`, `Philosophy`,
   `Scopes`, `InstallCTA`, `Footer`.
4. Wire `index.astro` using `MarketingLayout`.
5. Drop placeholder screenshot files under `site/public/screenshots/`.
6. Local verify: `cd site && bun install && bun run dev`, then `bun run build`.
7. Write `.github/workflows/deploy-site.yml`.
8. Write `.github/workflows/publish-extension.yml`.
9. Rewrite `README.md`.
10. Commit in logical chunks.

## Open items (for the user to handle post-implementation)

- Repo Settings → Pages → Source → "GitHub Actions".
- Create CWS listing, upload first build manually, obtain OAuth
  credentials, set four secrets.
- Provide real screenshots to replace the placeholders under
  `site/public/screenshots/`.
