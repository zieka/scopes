---
name: Scopes
description: A printed test target that the docked Scopes panel reads live.
colors:
  ink: "#050505"
  paper: "#f4f4f1"
  patch-1: "#e2401c"
  patch-2: "#ef7d1a"
  patch-3: "#f2c300"
  patch-4: "#8fbf2f"
  patch-5: "#1f9d55"
  patch-6: "#00a08a"
  patch-7: "#00a3c4"
  patch-8: "#2a48c9"
  patch-9: "#6a3fa0"
  patch-10: "#c2338f"
  patch-11: "#d9a384"
  patch-12: "#8a5a44"
  wedge-0: "#000000"
  wedge-10: "#1a1a1a"
  wedge-20: "#333333"
  wedge-30: "#4d4d4d"
  wedge-40: "#666666"
  wedge-50: "#808080"
  wedge-60: "#999999"
  wedge-70: "#b3b3b3"
  wedge-80: "#cccccc"
  wedge-90: "#e6e6e6"
  wedge-100: "#ffffff"
  dock-0: "#0a0a0b"
  dock-1: "#111113"
  dock-2: "#17181b"
  dock-3: "#1f2024"
  dock-border: "#2a2c31"
  dock-text: "#e7e8ea"
  dock-dim: "#9b9da4"
  dock-accent: "#6ee7b7"
  dock-danger: "#f87171"
typography:
  display:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(2.25rem, min(5.5vw, 11.5svh), 5.5rem)"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(2.5rem, 6.4vw, 6rem)"
    fontWeight: 900
    lineHeight: 0.92
    letterSpacing: "-0.035em"
  title:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(1.875rem, 3.5vw, 3.25rem)"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-0.03em"
  action:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(1.5rem, 2.7vw, 2.5rem)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.02em"
  lead:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(1.0625rem, 1.45vw, 1.25rem)"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.07em"
    fontVariation: "'wdth' 75"
    fontFeature: "'tnum'"
  control:
    fontFamily: "'Archivo Variable', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 800
    letterSpacing: "0.04em"
  mono:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.5
  dock-data:
    fontFamily: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  none: "0px"
  dock: "2px"
spacing:
  rule: "2px"
  gap: "clamp(6px, 0.7vw, 10px)"
  margin: "clamp(14px, 1.7vw, 24px)"
  cell-y: "clamp(12px, 1.3vw, 18px)"
  cell-x: "clamp(14px, 1.4vw, 20px)"
components:
  action-cell:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "clamp(12px, 1.3vw, 18px) clamp(14px, 1.4vw, 20px)"
  action-cell-hover:
    backgroundColor: "{colors.patch-1}"
    textColor: "{colors.wedge-0}"
  action-cell-on-field:
    backgroundColor: "{colors.wedge-0}"
    textColor: "{colors.patch-3}"
  action-cell-on-field-hover:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  copy-cell:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "clamp(12px, 1.3vw, 18px) clamp(14px, 1.4vw, 20px)"
  patch:
    backgroundColor: "{colors.patch-1}"
    textColor: "{colors.wedge-0}"
    rounded: "{rounded.none}"
    padding: "clamp(8px, 0.9vw, 12px) clamp(9px, 1vw, 14px)"
  choice-button:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
    height: "44px"
  choice-button-hover:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
  choice-button-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  grid-pick:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "clamp(12px, 1.3vw, 18px) clamp(14px, 1.4vw, 20px)"
    height: "72px"
  grid-pick-hover:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
  grid-pick-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  command-strip:
    backgroundColor: "{colors.wedge-0}"
    textColor: "{colors.patch-3}"
    typography: "{typography.mono}"
    rounded: "{rounded.none}"
    padding: "14px 16px"
  nav-link:
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    padding: "8px 0 6px"
  dock-button:
    backgroundColor: "{colors.dock-3}"
    textColor: "{colors.dock-accent}"
    typography: "{typography.dock-data}"
    rounded: "{rounded.dock}"
    padding: "4px 12px"
    height: "26px"
---

# Design System: Scopes

## Overview

**Creative North Star: "The Test Target"**

The page is a printed calibration target: a known image on white chart paper, with twelve numbered pigment patches, an eleven-step grey wedge, registration marks, and 2px ink rules. The Scopes panel is docked under it and reads it live, so every colour on the page is also a reading on an instrument. Nothing is decorative; a colour is on the page because the scopes can plot it.

Everything is flat, square, and edge to edge. Cells sit on an eight-column grid separated by a narrow gap of bare paper, like the gutters of a colour chart. Type is one heavy grotesque: black-weight statements in ink, and condensed caps for the few annotations a printed target carries (the chart line, wedge steps, captions). A patch prints its number and nothing else.

The one dark surface is the dock, a replica of the product's own DevTools panel in the product's own colours. It is a specimen of the product, not part of the page's visual language, and its palette, radii, and monospace type stay inside it.

**Key Characteristics:**
- Paper ground and ink type; the paper is the chart, not a card laid on something else.
- Twelve numbered patches are the page's only colours; grey lives in the eleven-step wedge and inside specimens. Patches are editable at runtime.
- Two patches appear at page scale as full-bleed colour fields.
- Square corners, 2px ink rules, no elevation, no gradients, no textures.
- Archivo Variable only: weight 900 for statements, 75% width caps for labels.
- Cells fill their grid tracks; the ground shows only as margin and gap.
- The scopes are what moves; the page changes colour, it does not animate.

## Colors

Two inks on white paper, and a chart of twelve flat pigments. The source of truth is `site/src/demo/patches.ts` (patches, wedge) and `site/src/styles/global.css` (ink, paper, wedge variables).

### Primary
- **Ink** (`ink`): all text on the ground, 2px rules, registration marks, the default action cell, the pressed state of every toggle, the focus ring.
- **Paper** (`paper`): the ground of every section that is not a colour field, text on ink, the hover fill of the action on a colour field, and the fill of light specimen blocks.

### Secondary
- **The twelve patches** (`patch-1` to `patch-12`): the chart, the footer colour bar, specimen blocks, the hover fill of the hero action (patch 1), and two full-width colour fields (patch 8 for the argument, patch 3 for install). Always referred to by number; the number is what the scope trace is labelled with. The names in `patches.ts` (Vermilion, Orange, Yellow, Lime, Green, Teal, Cyan, Blue, Violet, Magenta, Skin light, Skin dark) are for accessible names only and are never printed.

### Neutral
- **Grey wedge** (`wedge-0` to `wedge-100`, 10% steps of sRGB value): the wedge strip, specimen grounds and tones, specimen placeholder lines. `wedge-0` and `wedge-100` are the two "on" colours for text set on a patch.

### Dock (product replica, not page palette)
- **Dock surfaces** (`dock-0` to `dock-3`, `dock-border`): panel ground, bars, pane heads, raised controls, 1px hairlines. Scope canvases sit on pure black.
- **Dock text** (`dock-text`, `dock-dim`): values and dim uppercase labels.
- **Dock accent and danger** (`dock-accent`, `dock-danger`): running state, the focused pane title, active grid row, focus ring; the Stop button. Used at 8% to 65% alpha for tints and borders.

### Named Rules
**The Patch Palette Rule.** Outside the dock, every colour is a numbered patch, a wedge step, ink, or paper. A new hue is added as a patch, with a number, or not at all.

**The On-Colour Rule.** Patches are editable at runtime, so anything set on patch N takes its text colour from `--on-pN` (pure black or white, picked by luminance, never under 4.58:1). Never hard-code ink or paper on a patch.

**The Paper Ground Rule.** The ground is `paper` on every section that is not a colour field. Grey is something the page measures, not something it stands on: it appears in the wedge and inside specimens, never as a section, cell, or hover fill.

**The Dock Border Rule.** Dock colours never leave the dock. Page colours enter it only as data (numbered leader marks, grid colours, the highlighted leader label) and for the one install link in its bar, which is paper with ink text.

## Typography

**Display Font:** Archivo Variable, width axis loaded (with Helvetica Neue, Arial, sans-serif)
**Body Font:** Archivo Variable
**Label/Mono Font:** Archivo Variable at 75% width for labels; system monospace (ui-monospace, SF Mono, Menlo, Consolas) for literal machine text and the dock

**Character:** One grotesque doing everything by weight and width. Statements are black and tight; annotations are condensed caps with tabular figures, the voice of a chart legend.

### Hierarchy
- **Display** (900, clamp 2.25rem to 5.5rem, line-height 0.98, -0.035em, word-spacing 0.1em): the hero statement, one per page, in ink with one phrase emphasised in patch 1 (the chart's red, never italic), broken into three lines by hand and sized so the longest line holds in its four-column cell. Below 1024px it runs full width at up to 10.4vw.
- **Headline** (900, clamp 2.5rem to 6rem, 0.92, -0.035em, word-spacing 0.1em, balanced wrap): the statement on a full-width colour field.
- **Title** (900, clamp 1.875rem to 3.25rem, 0.98, -0.03em, word-spacing 0.08em, balanced wrap): section headings on plates and the DevTools section.
- **Action** (900, clamp 1.5rem to 2.5rem, 1.0, -0.02em, word-spacing 0.06em): the name on an action cell; toggle names and patch numerals share the weight at similar size. Scales to 4.25rem on the install field.
- **Lead** (600, clamp 1.0625rem to 1.25rem, 1.3, max 36ch): the reading instruction under a title.
- **Body** (500, 1.0625rem, 1.4, max 38 to 52ch): captions and paragraphs.
- **Label** (700, 0.8125rem, 75% width, 0.07em, uppercase, tabular figures): the chart line in the header, wedge steps (800), action footers, figure captions, footer.
- **Control** (800, 0.875rem, normal width, 0.04em, uppercase): choice buttons; nav links use the same style at 700.
- **Mono** (600, 0.8125rem): shell commands, `kbd`, inline code. Dock data is the same stack at 11px, 400, uppercase with 0.08 to 0.14em tracking for pane labels.

### Named Rules
**The Word-Space Rule.** At weight 900 with negative tracking the space glyph closes up and words fuse. Any heading tracked at -0.02em or tighter gets word-spacing back (0.06em to 0.1em).

**The Leading Floor Rule.** Multi-line 900 statements with descenders are set no tighter than 0.98 on the ground; tighter than that and one line's descenders touch the next line's ascenders. 0.92 is used only for the headline on a colour field.

**The Two Caps Rule.** Uppercase is for annotations and controls only: condensed (75% width) when it labels a thing, normal width when it is a thing you press. Statements and section headings are sentence case.

## Layout

An eight-column grid with equal `1fr` tracks, `gap` between cells, and `margin` at the page edge. Cells span whole columns and fill their tracks, so bare paper is visible only as gutters and margins. The first viewport is the chart: a 54px header strip closed by a 2px rule, an 8 by 3 cell grid (statement spanning 4 by 2, action cell and copy cell under it, twelve patches in the right half), and the wedge strip running full width. The three rows are sized to match: two flexible rows of at least 88px and a third whose cells take a third of the room left by header, wedge, and gaps.

A fixed dock occupies the bottom of the viewport (`clamp(216px, 46svh - 120px, 300px)`, 40px when collapsed). Sections size to the viewport minus the open dock, and keep that size when the dock collapses so collapsing never reflows the page. The body is padded by the dock's height and scroll targets are padded by it too.

Sections on the ground are separated by a 2px ink rule inset to the page margin; the plates and the DevTools section share this construction. The only other way a section is set apart is by becoming a full-bleed colour field in one patch colour. Vertical padding is fluid in `svh`: about 7svh above plates and the DevTools section (10svh below the latter), 13svh on fields. Text columns hold a measure (36 to 52ch) inside their grid span.

Responsive behaviour: below 1024px the chart grid drops to six columns, the statement takes a full row, and plates, the DevTools section, and fields become single column; the dock shows one pane at a time behind a four-tab row. Below 640px the chart is four columns, action and copy cells go full width, the header keeps two nav links and drops the chart line and registration mark, and the dock is `clamp(250px, 36svh, 300px)` with a 44px bar.

## Elevation & Depth

Flat. There are no drop shadows, gradients, blurs, or textures anywhere, including the dock. Layers are told apart by colour and by the 2px ink rule. `box-shadow` appears only as an inset ring, which is a drawn border that does not change layout: a 3px ring in the patch's own on-colour on hover, and the filled state of the grid switch.

### Named Rules
**The Printed Surface Rule.** Nothing casts a shadow or sits above anything else. Inset rings are ink on the surface, not elevation. The dock is fixed to the viewport edge with a 1px hairline, not floated.

## Shapes

Square corners everywhere outside the dock (0px). Lines are 2px ink: section rules, button borders, cell and specimen edges, list dividers, image frames, underlines on hover. The only curve on the page is the registration mark (a 26px circle and crosshair, 2px stroke); the arrow on action cells is a 2.5px square-capped stroke.

**The Ruled Edge Rule.** A paper-coloured thing on the paper ground gets its edge from a 2px ink rule, never from a tint or a fill: the copy cell, the light vectorscope specimen, the screenshot frame.

The dock follows the product instead: 2px to 3px radii on its controls, 1px hairlines, and small round status dots.

## Components

### Action cell
The primary action is a patch, not a button shape: a cell that fills its grid tracks.
- **Shape:** square, no border, flex column with the action name on top and a label plus diagonal arrow at the foot.
- **Default:** ink ground, paper text. On a colour field it inverts the field: the field's on-colour as ground, the field's patch colour as text.
- **Hover / Focus:** over 0.2s the cell takes a colour it is not sitting on. On the paper ground it becomes patch 1 with patch 1's on-colour; on a colour field it becomes paper with ink text. Focus is a 3px outline offset 3px (ink on the ground, current colour on a field).

### Patch
- **Style:** square cell in its patch colour with a 900 numeral top left and nothing else printed on it. No name, no value. The colour's name lives only in the input's accessible name. The whole cell is a native colour input.
- **Hover / Focus:** inset 3px ring in the on-colour; 3px ink outline when focused.
- **Wedge steps** are the same idea at 36px high with only the step value, in white below 50 and black from 50 up. The strip is framed by a 2px ink rule, so its white end keeps an edge on the paper ground.

### Choice buttons and grid picks
- **Style:** 2px ink border, transparent ground, uppercase control text, minimum 44px high. Grid picks are full-width rows (minimum 72px) with a 22px square switch, a 900 name, and a body line.
- **States:** hover draws a second 2px ink rule inside the border (an inset ring, the same device as the patch hover); `aria-pressed` fills ink with paper text; the switch fills solid. Active state moves down 1px.

### Cells, sections, and fields
- **Copy cell:** transparent ground with a 2px ink border, ink text, same padding as the action cell; a short paragraph on top and a label line at the foot.
- **Ruled section:** an eight-column block on the ground opened by a 2px ink top rule. Used for each plate and for the DevTools section, where the real product screenshot is framed with a 2px ink border and captioned with a label.
- **Colour field:** full-bleed section in one patch colour, all text in that patch's on-colour.
- **Numbered steps:** rows between 2px rules with a 900 tabular numeral.

### Command strip
- **Style:** the field's on-colour as ground and its patch colour as text, mono, one scrolling line, with a Copy button separated by a 2px rule that inverts on hover.

### Navigation
- **Style:** wordmark (icon plus 900 caps at 112% width) left, links right, registration mark at the far edge. Links are uppercase with a 2px underline that appears on hover. Inline links in prose are underlined at 2px, 4px on hover.

### Specimen
A mock page drawn with absolutely positioned flat blocks in wedge and patch colours, each lettered or numbered so the matching trace in the dock can carry the same mark. A specimen that is grey or dark is its own edge; a paper one takes a 2px ink border. Blocks change colour over 0.45s when a choice is made; they never move.

### Dock
The product's panel: a 40px bar (brand dot, capture button, state chips, scale toggle), then four panes with a head, a black canvas, and a foot scale. Mono 11px, 1px hairlines, mint accent for running and focus, red for Stop. It collapses to its bar with a 0.42s transform. Controls here are copied from the product and are not a model for page controls.

## Do's and Don'ts

### Do:
- **Do** keep the ground `paper` and build with cells that fill grid tracks, separated by `gap`.
- **Do** give a paper-coloured cell, specimen, or image its edge with a 2px ink rule.
- **Do** take text colour on any patch from its `--on-pN` variable, because the patch may be recoloured by the visitor.
- **Do** refer to colours by patch number, print only the number on a patch, and give anything the scopes should label a letter or number.
- **Do** set headings at weight 900 with negative tracking and restore word-spacing.
- **Do** use condensed caps labels for annotations on things (the chart line, steps, captions), with tabular figures.
- **Do** draw every line at 2px ink and keep corners square outside the dock.
- **Do** show pressed state by swapping ink and paper, over 0.2s with `cubic-bezier(0.16, 1, 0.3, 1)`, and honour reduced motion.
- **Do** keep monospace for literal machine text (commands, keys, code) and for the dock.

### Don't:
- **Don't** introduce a colour that is not a patch, a wedge step, ink, or paper. Product screenshots and the icon are the only exceptions, because they are pictures of the product.
- **Don't** put grey under page content. No grey ground, no grey section, no grey cell; grey is in the wedge and the specimens.
- **Don't** print colour names or measured values on patches.
- **Don't** use drop shadows, gradients, blurs, or textures. Inset rings as drawn borders are fine.
- **Don't** round corners outside the dock. The registration mark is the page's only circle.
- **Don't** make dark page sections or dark chrome. Ink appears as a cell, a specimen, or a pressed state; the dock is the only dark surface.
- **Don't** borrow the dock's mint accent, hairlines, radii, or 11px mono for page elements.
- **Don't** animate layout, entrances, or scroll effects. Motion on the page is colour transitions, the dock's collapse, and the scopes redrawing.
