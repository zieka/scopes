# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Design-minded frontend developers judging the pages they build. Most have never read a waveform or vectorscope, so anything that presents a scope must also teach how to read it. Some have a photo or film background; they are not the primary user.

## Product Purpose

Scopes is a Chrome extension that points the instruments of cinematography and color grading at a live browser tab: color histogram, waveform monitor, vectorscope, and composition grids. The scopes read the rendered pixels of the tab continuously, like a broadcast monitor.

It exists because web development has optimized for accessibility and UX metrics and lost the visual art dimension. A page can pass every audit and still be visually flat.

Success: a developer sees their page as an image, with weight, balance, color harmony, and hierarchy, and makes their own judgment about it.

## Positioning

Instruments a colorist or director of photography would recognize, accurate to that tradition, aimed at the one surface where a web page's image actually lives: the rendered tab, live. Scopes inform judgment; they never score a page or say pass or fail. It is not an accessibility, compliance, or performance tool.

## Operating Context

- Chrome and Chromium browsers (Arc, Brave, Edge), inside DevTools, in a panel named "Scopes".
- The user enables capture per tab with the toolbar action or Alt+S, then presses "Start capture" in the panel.
- Analysis covers the viewport only; one viewport is one shot.
- Free, MIT licensed, no account. Distributed through the Chrome Web Store, GitHub Releases, and `scripts/install.sh`.
- Product site: `site/` (Astro, Tailwind, Starlight installed and dormant), deployed to GitHub Pages at `https://zieka.github.io/scopes/` with base path `/scopes/`.

## Capabilities and Constraints

Confirmed in code (`src/entrypoints/devtools-panel/App.svelte`, `src/lib/`):

- Color histogram: RGB overlay, parade, and luma modes; 0 to 100 scale.
- Waveform monitor: luma, parade, and RGB modes; plotted left to right across the frame.
- Vectorscope: BT.709.
- Scale toggle, log or linear, applied to all scopes.
- Composition grids drawn over the live page: thirds, golden, columnar (1 to 48 columns, default 12), center. One grid active at a time, each with its own color.
- Panel states: idle, starting, running, error; "no signal" when not capturing.
- Permissions: `tabCapture`, `storage`, `activeTab`.

Open, not confirmed by the user:

- README and current site copy say "side panel". The shipped surface is a DevTools panel. Inferred from code; treat "side panel" wording as stale.
- Existing site copy lists safe-action and safe-title rectangles and a golden spiral. The config types hold these fields; whether the shipped panel exposes them is unverified.

## Brand Commitments

- Name: Scopes. Icon: `public/icon/*.png`, unchanged.
- Copy rules (from `docs/plans/2026-04-14-site-and-publish-design.md`): no accessibility, WCAG, compliance, or performance framing; no marketing cliches; no emoji; address a reader who already cares about the image.
- Inform, don't verdict.
- Accuracy to film tradition: scope names, modes, and grids match what a colorist or director of photography would recognize.

## Evidence on Hand

- Screenshots: `site/public/screenshots/hero.png` (2000x1250, full panel under a live page with grid overlays), `histogram.png`, `waveform.png`, `vectorscope.png`, `grids.png` (small panel crops).
- Chrome Web Store listing: `https://chromewebstore.google.com/detail/scopes/pehngfiigfddlacpjhblhpeedlmdaaic`.
- Source: `https://github.com/zieka/scopes`.

- The extension's scope code (`src/lib/scopes`): the site may import it from `src/` to run real scopes live in the page. Confirmed; this makes the site build depend on that code.

Open: whether other proof exists was asked and not answered. Until confirmed, treat testimonials, user counts, ratings, press, and benchmarks as absent and never invent them.

## Product Principles

1. Show the image, leave the judgment to the person.
2. Be accurate to the instruments' tradition; a professional should recognize every readout.
3. Teach the reading: an unread scope is noise to this audience.
4. Live over snapshot: the meters move as the page changes.
5. Speak to craft, never to compliance.
