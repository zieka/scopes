# Scopes — Agent Access Design

*Let a developer's AI agent read the scopes the developer sees, and operate the instrument.*

## Purpose

Today scope data is computed, drawn, and discarded inside the DevTools panel. An agent helping with a page's visual design cannot see it. This design gives an agent two things: compact scope readings, and the panel's controls.

The agent is a second operator, not a judge. It reports readings and what they suggest. The developer makes the call.

## Assumptions

- **A1** The agent is a coding agent on the developer's machine that speaks MCP (Model Context Protocol): Claude Code, Cursor, and similar.
- **A2** The agent reads at snapshot rate (about 2 per second at most), not per frame.
- **A3** No backend. Data leaves the machine only when the agent sends it to its own model.
- **A4** Chrome Web Store distribution: no new permission warnings.

## Objectives

- **O1** A reading fits model context: about 2 KB (estimate, about 130 numbers).
- **O2** One instrument: live agent readings come from the same frame and the same math the developer sees.
- **O3** The agent can operate every panel control, and the developer sees every change.
- **O4** Readings describe, never grade. No scores, thresholds, or pass/fail.
- **O5** Off by default. The developer can see when an agent is connected.
- **O6** Readings are available without the extension, for unattended use (CI, autonomous agents).

## Approaches

| | A. Local MCP server + panel WebSocket | B. Page API (`window.__scopes`) | C. WebMCP (`navigator.modelContext`) | D. Native messaging |
|---|---|---|---|---|
| Works with coding agents today | yes | only agents that run page JS | no | yes |
| Install cost | one MCP config line | none | none | host manifest per OS |
| Exposes capture data to page scripts | no | yes | no | no |
| Stable platform | yes | yes | experiment as of May 2026 | yes |

**Picked: A.**

- B: tab capture includes cross-origin iframes, so a page script calling the API could read pixel statistics it is not allowed to see. Works against O5.
- C: origin trial as of May 2026, estimated desktop ship Chrome 157. Current status not checked. Revisit when shipped; the tool definitions carry over.
- D: same reach as A with a heavier install.

O6 is met by the same MCP server analyzing an image file with no browser.

## Architecture

```
agent <-stdio MCP-> scopes-mcp (Node) <-ws://127.0.0.1-> DevTools panel <-> content script (grids)
                         |
                         +-- scopes_analyze_image(path) -> core, no browser
```

### 1. Core (`src/lib/scopes/`)

- Split compute from draw in `waveform.ts` and `vectorscope.ts`, as `histogram.ts` already does. Export the compute functions.
- Add `readings.ts`: `computeReadings(image, frame) -> ScopeReadings`. Options (`detail`) arrive in phase 3 with their first consumer.
- Type inputs as `{ data, width, height }`, not `ImageData`, so the same code runs in Node. No DOM access. (O2, O6)

### 2. Panel (`src/entrypoints/devtools-panel/`)

- "Agent access" toggle in the toolbar. Off by default; not persisted, so it resets when DevTools closes. (O5)
- When on, the panel opens a WebSocket to the local server and answers commands.
- Commands call the same functions the buttons call (`setHistogramMode`, `selectGrid`, `startCapture`, ...), so agent changes show in the UI. (O3)
- `read` computes readings from `lastFrame`. (O2)
- Indicator: "agent connected", pulses on each read. (O5)

Why the panel owns the socket, not the background service worker: the panel already holds the frames and the control state, the socket dies with DevTools, and no service-worker keepalive is needed.

### 3. Server (`mcp/`, new package beside `site/`)

- stdio MCP server plus a WebSocket server on `127.0.0.1`.
- Rejects any WebSocket whose `Origin` is not `chrome-extension://...`. Web pages cannot forge that origin.
- Port: first free in 47600-47609. The panel connects to every port in the range that answers, because each agent session starts its own stdio server.
- Imports core by relative path for `scopes_analyze_image`.
- Built on `@modelcontextprotocol/server` (SDK v2); `sharp` decodes image files. Built to one JS file that runs under Node 20.9 or newer; dependencies stay in `mcp/node_modules`.
- Package `scopes-mcp`, `private` until the owner decides to publish. The npm name is unchecked.

## Readings (schema v1)

```jsonc
{
  "v": 1,
  "frame": { "url": "...", "title": "...", "source": [1920, 1080], "analyzed": [480, 270], "scroll": [0, 840], "ageMs": 12 },
  "luma": { "p1": 2, "p5": 6, "p50": 91, "p95": 100, "p99": 100, "mean": 78, "clipLow": 0.01, "clipHigh": 0.42, "bins16": [/* 16 shares */] },
  "rgb": { "r": { /* as luma, no bins16 */ }, "g": {}, "b": {} },
  "waveform": { "bands": [/* up to 16, left to right */ { "p5": 4, "p50": 88, "p95": 100 }] },
  "vectorscope": {
    "targets": { "R": 103, "Yl": 175, "G": 230, "Cy": 283, "B": 355, "Mg": 50 },
    "neutral": 0.83,
    "satMean": 6, "satP95": 41,
    "hue12": [/* 12 sectors of 30 degrees, share of non-neutral pixels */],
    "peaks": [{ "hueDeg": 212, "sat": 54, "share": 0.07 }]
  }
}
```

- Levels: 0-100, percent of full scale (reads like IRE).
- Hue: degrees on the BT.709 CbCr plane, same orientation as the drawn vectorscope. Not HSL hue; `targets` gives the angle of each primary and secondary so the numbers can be read without a guide.
- Saturation: percent of the scope's outer ring. The six targets at full strength reach 100-119.
- Shares: 0-1.
- `frame.url`, `title`, `scroll`: `null` when the page cannot be reached (`chrome://`, a tab opened before the extension loaded).
- `frame.url` is clipped to 300 characters and `title` to 100, ending in `…`, to hold the size budget.
- Image file: `url`, `title`, `scroll` are `null`, and `source` is the image's size as displayed (EXIF rotation applied).
- `frame.ageMs`: `null` for an image file. A file has no capture time, and a changing number would break snapshot diffs in CI.
- `peaks`: up to 3. Each is the 30 degrees around a center, chosen by the pixels in that window; two colors with a gap between them stay two peaks. A wider spread of hue leaves pixels in no peak.
- `neutral`: share of pixels below a chroma threshold. Most pages are mostly white or gray; without this the hue numbers are noise.
- `detail: "full"` adds 256-bin histograms.
- `render: true` adds PNGs of the scope canvases, so an agent with vision reads the same picture the developer does.

No field is a judgment. "clipHigh 0.42" is a reading; "too bright" is not in the schema. (O4)

### Image files

`scopes_analyze_image` brings a file to the panel's analysis shape before reading it:

- Converted to sRGB; an embedded color profile is applied.
- Transparent areas read as white, a browser's default page background.
- EXIF orientation applied, so waveform bands run left to right as displayed.
- First frame of an animation.
- Downsampled to at most 480 wide, never enlarged, with a linear kernel. Sharper kernels ring past the source's range and would report clipping that is not there.
- SVG is refused: librsvg is not a browser, and an SVG can pull in other files.
- Only a regular file is read. A directory, pipe, or device is refused by name.
- A tool error is one line and at most 2048 characters, the same ceiling as a reading.
- Known limit: a 16-bit file with an embedded color profile reads saturated colors a few levels off (pure red reads about 254, 6, 3). 8-bit files read exactly. No clean fix found.

## Tools

| Tool | Does |
|---|---|
| `scopes_status` | Connected sessions, capture state, modes, scale, active grid |
| `scopes_read` | Readings from the newest frame. Options: `detail`, `render` |
| `scopes_set` | Histogram mode, waveform mode, scale, grid (kind, color, columns) |
| `scopes_capture` | Start or stop capture |
| `scopes_analyze_image` | Readings from an image file. No extension needed |

- Tool descriptions carry a short reading guide and the rule: report readings and what they suggest; do not grade.
- `scopes_capture start` can fail: Chrome needs a user click or `Alt+S` on the tab before `tabCapture` works. The tool returns `needs_user_gesture` with that instruction for the agent to relay. Removing this needs a broader permission (against A4), so it stays.
- More than one session connected: tools take a `session` id from `scopes_status`.
- Results are compact JSON as text content. `structuredContent` can come in phase 3, for all tools at once.

## Phases

1. **Readings.** Core split, `readings.ts`, and a "Copy readings" button that puts the JSON on the clipboard. Proves the schema with no transport; a developer can paste readings to any agent. (O1, O2, O4)
2. **Headless.** `mcp/` with `scopes_analyze_image`. No extension changes. (O6)
3. **Live.** Toggle, WebSocket, `scopes_status` / `scopes_read` / `scopes_set` / `scopes_capture`. (O2, O3, O5)

## Non-goals

- Scores, thresholds, pass/fail. (O4)
- The agent navigating or clicking the page. Its own browser tools do that.
- Readings for one element (crop by selector). Likely next; not in v1.
- Streaming readings.
- A CLI for the headless path. O6 is met through MCP; a CI job with no agent needs an MCP client.

## Unverified: spike before phase 3

- A packed MV3 panel page can open `ws://127.0.0.1`. Chrome's default extension policy has no host restriction on connections; not tested here.
- Frames stay fresh while the Scopes panel is hidden behind another DevTools tab. `requestVideoFrameCallback` may throttle. Fallback: grab a frame at read time; `ageMs` reports staleness either way.
- Live readings (tab capture video) and screenshot readings match. The two color pipelines may differ by a few levels. Resampling differs too: canvas `drawImage` in the panel, a linear kernel for files. Measure on a known test page.

## Left to the builder

- WebSocket message shapes; add them to `src/lib/messaging/protocol.ts`.
- Reconnect timing while the toggle is on.
