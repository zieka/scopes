# Scopes — MVP Design

*A Chrome extension that brings cinematographer-grade visual scopes to web development.*

## Purpose

Web development has over-optimized for accessibility audits and efficiency metrics, and in the process has lost touch with visual craft. A page can pass every a11y check and still be visually unbalanced, tonally flat, or compositionally weak. Scopes brings the instruments of video and photography — histogram, waveform, vectorscope, composition grids — into the browser so developers can *see* their pages the way a director of photography sees a shot.

Scopes is not a compliance tool. It does not issue verdicts. It is an instrument that informs judgment.

## North Star

- Feels like a high-end camera's EVF overlay, not a web-dev utility.
- The viewport is the frame. Each viewport = one "shot."
- Real-time, continuous readouts — scopes move as you scroll, hover, and tune.
- Professional conventions (proper scales, tick marks, authentic trace rendering) so pros recognize the tool, without alienating devs new to scope-reading.
- Subjective by design. Scopes inform the developer; they do not grade or gate.

## Audience

Design-conscious frontend developers who care about visual composition. Some will have photo or film backgrounds and will recognize the conventions immediately. Others will learn to read scopes as they use the tool.

## MVP Scope

Phase 1 ships two features:

1. **Color Histogram** — overlaid RGB by default, with toggles for RGB Parade and Luma-only views. Logarithmic Y scale by default.
2. **Grid & Composition Overlays** — Rule of Thirds, Golden Ratio (phi grid), Columnar grid (configurable N columns + gutters), Center Cross / Safe Areas. Each independently toggleable.

Phase 2: Waveform Monitor (luma + RGB parade).
Phase 3: Vectorscope.

## User Surfaces

### DevTools Panel — controls only

A new "Scopes" tab is registered inside Chrome DevTools via `chrome.devtools.panels.create()`, sitting alongside Elements / Console / Network / Sources. It contains:

- Capture state toggle (start/stop tab capture for the inspected tab)
- Scope toggles (Histogram on/off, display mode, scale)
- Grid overlay toggles (Thirds / Golden / Columnar / Center) with per-grid configuration
- Opacity, size, and position controls for the overlay display
- Per-site preference status

The DevTools panel does **not** render scope readouts. It is a configuration surface only.

**Why DevTools instead of a side panel:** `chrome.sidePanel` is implemented unevenly across Chromium browsers (Arc, for example, does not render it reliably). `chrome.devtools.panels.create()` is universally supported. DevTools also undocks into a separate window, which pairs naturally with a fullscreen page + floating overlay — the "director's monitor beside the camera" workflow. And web developers already have DevTools open most of the time; this puts scopes where their hands already are.

**Tradeoff accepted:** DevTools must be open to toggle scopes. For "visual review without DevTools" workflows, a future phase can add a keyboard shortcut to toggle grids directly, or a minimal always-on handle attached to the overlay itself. Not needed for MVP.

### Page Overlay — the display

All visual output — histograms, grid lines, future waveform/vectorscope — renders as a floating overlay injected into the page by a content script. Implementation:

- Shadow DOM container (isolates styles from the host page)
- Draggable, resizable, with minimal chrome (drag handle, collapse, opacity slider)
- Rides above the viewport so the user can hide Chrome's chrome (F11) and review the page with the scopes floating on top, like a camera EVF
- Separate layers for scope readouts (canvas/WebGL) and grid lines (SVG)
- Pointer-events pass through on grid lines so they never block clicks on the page below

### Keyboard

- `Alt+G` cycles through grid presets
- `Alt+Shift+G` hides all grids
- (Other shortcuts TBD during implementation)

## Activation Model

- The DevTools panel has an explicit "Start capture" toggle that the user clicks to begin tab capture. This click is the user gesture required by `chrome.tabCapture`.
- The target tab is whatever DevTools is currently inspecting (`chrome.devtools.inspectedWindow.tabId`) — no guessing about active windows.
- Closing the DevTools panel (or DevTools itself) stops capture.
- No window-picker dialog — `chrome.tabCapture` is targeted to the inspected tab.

## Persistence

Grid configurations persist per-origin in `chrome.storage.local`. If you turn on the 12-column grid on `stripe.com`, it comes back next time you open Stripe. Scope toggles and display preferences are global. Session-only state (current capture target, overlay position) is not persisted.

## Capture Pipeline

```
┌────────────────┐   streamId   ┌─────────────────┐  MediaStream  ┌──────────────┐
│ DevTools Panel │ ───────────▶ │  Content Script │ ────────────▶ │  <video> el  │
│   (controls)   │              │  (shadow DOM)   │               └──────┬───────┘
└────────────────┘              └─────────────────┘                      │
                                                                         ▼
                                                              ┌────────────────────┐
                                                              │ requestVideoFrameC │
                                                              │ allback (~30fps)   │
                                                              └──────────┬─────────┘
                                                                         │
                                                                         ▼
                                                              ┌────────────────────┐
                                                              │ WebGL analysis     │
                                                              │ (histogram shader) │
                                                              └──────────┬─────────┘
                                                                         │
                                                                         ▼
                                                              ┌────────────────────┐
                                                              │ Overlay canvas     │
                                                              │ (scope render)     │
                                                              └────────────────────┘
```

**Steps:**
1. User opens DevTools on a tab and switches to the Scopes panel, then clicks "Start capture".
2. DevTools panel calls `chrome.tabCapture.getMediaStreamId({consumerTabId: chrome.devtools.inspectedWindow.tabId})`, obtains an opaque stream ID.
3. DevTools panel messages the stream ID to the content script via `chrome.tabs.sendMessage`, addressing the inspected tab.
4. Content script calls `navigator.mediaDevices.getUserMedia({video: {mandatory: {chromeMediaSource: 'tab', chromeMediaSourceId: streamId}}})`.
5. Resulting MediaStream is attached to a hidden `<video>` element inside the shadow-DOM overlay.
6. Per frame (via `requestVideoFrameCallback`, falling back to `requestAnimationFrame`), upload the video frame as a WebGL texture and run the active scope shaders.
7. Write shader output to an overlay `<canvas>` (visible scope readout).

**Risk / spike required:** The "content script consumes tab-capture stream ID" path must be verified with a standalone spike before committing. If content scripts cannot consume tab-capture stream IDs (behavior varies across Chrome versions), fall back to: offscreen document holds the MediaStream, processes frames into an `OffscreenCanvas`, and transfers the canvas (or per-frame `ImageBitmap`s) to the content script via `postMessage`. This is the architectural contingency.

## Histogram Shader (Phase 1)

- 256-bin histogram per channel (R, G, B, luma) computed in WebGL.
- Approach: render the source texture into an intermediate framebuffer where each pixel contributes `+1` to its bin via additive blending, one point-sprite draw call per pixel. (Standard GPU histogram technique.)
- Alternative if performance demands it: downsample the source (e.g., analyze at 960×540 even if viewport is larger) before histogram pass. Perceptually equivalent for a statistical scope.
- Output: four 256×1 textures (R, G, B, luma) that the display shader reads to draw the actual histogram curves.
- Display: antialiased filled curves, logarithmic Y by default, linear toggle. Overlaid mode draws all three RGB channels with additive blending (white where all overlap). Parade mode draws three side-by-side panels. Luma mode draws a single grayscale curve.

## Grid Overlay Rendering (Phase 1)

- Grid layer is an SVG inside the shadow DOM, sized to the current viewport (updates on `resize`).
- Lines stroke at 1px at device pixel ratio, subtle opacity (default ~30%, user-adjustable).
- Colors chosen for visibility on both dark and light pages — default is a mid-neutral with a thin contrasting halo.
- Pointer-events: none, so grids never block page interactions.
- Each grid is an independent `<g>` group, toggleable without re-mounting.

**Supported grids in MVP:**
- **Rule of Thirds:** two vertical lines at 1/3 and 2/3, two horizontal lines at 1/3 and 2/3.
- **Golden Ratio (phi grid):** four lines at phi proportions (0.382 and 0.618 on each axis). Optional phi spiral as a toggle.
- **Columnar:** N columns with configurable gutter width. Defaults: 12 columns, 16px gutters, max-width optional.
- **Center Cross + Safe Areas:** center vertical and horizontal lines; optional "title-safe" (80%) and "action-safe" (90%) rectangles borrowed from broadcast conventions.

## Visual Language

**Hybrid — modern frame, classic instrument inside.**

The DevTools panel and overlay chrome read as a modern 2026 dev tool: dark neutral surface, thin strokes, sans-serif labels, restrained spacing, subtle controls. No skeuomorphic rivets or fake CRT bezels.

The scope readouts themselves, rendered inside that chrome, follow authentic video-monitor conventions:

- Tick marks at 0 / 25 / 50 / 75 / 100 IRE on waveform and histogram axes.
- Gridlines at standard percentages.
- Per-channel traces tinted R/G/B at authentic saturation, with optional subtle glow.
- Monospaced numeric labels.

This way the tool reads as *serious instrument* to anyone who recognizes the conventions, without cosplaying as a 1990s Tektronix WFM.

## Tech Stack

- **Framework:** [WXT](https://wxt.dev) — MV3-first extension framework on Vite. Handles manifest generation, devtools panel wiring, content script injection, offscreen documents, and HMR.
- **UI layer:** [Svelte](https://svelte.dev) — compiles to tiny reactive output, ideal for instrument UIs that update per frame without React reconciliation overhead.
- **Language:** TypeScript — type safety for WebGL bindings, message payloads, and the stream-ID dance between DevTools panel and content script.
- **Rendering:** WebGL 2 (WebGL 1 fallback if needed) for histogram and future scope shaders. SVG for grid overlays.
- **Storage:** `chrome.storage.local` for per-origin grid preferences.
- **Testing:** Vitest for unit logic (shader helpers, message protocols). Playwright with Chrome extension loader for end-to-end (DevTools panel opens → start capture → histogram shows expected distribution on a known test page).

## Performance Budget

- Target sustained 30fps scope updates on a 1920×1080 viewport.
- Downsample source to 960×540 before analysis if needed.
- All per-frame work on GPU.
- Grid overlay has zero per-frame cost; only re-renders on viewport resize or config change.

## Open Questions (for implementation plan, not this design)

- Exact message protocol between DevTools panel and content script (JSON schema).
- Should the overlay position persist across tabs, or reset per tab?
- How to handle pages with CSP that blocks inline styles or `eval` — shadow DOM should be immune, but verify.
- iframes inside the page: tab capture should capture the composed frame, but test with Stripe-style checkout iframes.
- Fullscreen API interaction: does the overlay ride along when the page itself enters fullscreen, or only when the user hides Chrome UI?
- DPR / retina handling for histogram canvas.

## Out of Scope for MVP

- Waveform monitor (Phase 2)
- Vectorscope (Phase 3)
- False color / zebras / focus peaking (possible Phase 4)
- Frame comparison / diff mode
- Snapshot export
- Firefox / Safari support (Chrome MV3 only)
- Per-element analysis or DOM-aware cropping
- Video / canvas element isolation (analyze only the rendered frame, not individual page elements)

## Success Criteria for MVP

- Opening DevTools on any tab shows a "Scopes" panel alongside Elements/Console/Network.
- Clicking "Start capture" in the Scopes panel starts tab capture on the inspected tab without a window-picker dialog.
- Histogram overlay appears within ~500ms of capture start and updates smoothly at ~30fps.
- Toggling grid presets in the Scopes panel shows grids immediately on the page.
- Grid preferences persist per-origin across reloads.
- The whole experience feels like turning on a monitor — not launching a web app.
