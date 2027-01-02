# Canvas Chrome

Everything around and inside the canvas that is not a shape. Gesture-driven overlays (selection, marquee, draft shapes) live in [`gestures.md`](./gestures.md).

## Window Layout

`src/App.tsx`

Everything floats over one Page. The Artboard is centred in the window, not in the space between the islands.

| Part                | Place                                                             |
| ------------------- | ----------------------------------------------------------------- |
| Top bar             | Top 56px, without a surface of its own. Wordmark and theme switch |
| Canvas Settings Bar | Centred in the row of the top bar. Tooltips open downwards        |
| Left island         | 12px from the left edge, 64px from the top. Icons and Layers      |
| Right island        | 12px from the right edge. Position to Export                      |
| Toolbar             | Centred, 16px above the bottom edge. Tooltips open upwards        |

`<main>` fills the window and holds the Artboard and both bars. The islands are positioned on their own, so a change of an island moves none of the three. In a window of 1280 × 720 nothing overlaps; `e2e/islands.spec.ts` checks both.

## Islands

`src/components/Island.tsx`, `src/components/PanelSection.tsx`

An island is 248px wide and as tall as its content, up to 12px above the bottom edge of the window. Beyond that its content scrolls. The surface is an opaque `bg-card` with `shadow-island`, which the toolbar and the Canvas Settings Bar share. One line separates the title row from the sections. The sections have no lines between them.

**Sections.** Each section is a `PanelSection` with an `id` from `src/types/islands.ts`. Its title is a button with `aria-expanded`. A folded section shows its `summary` next to the title, "Mixed" for a mixed selection. The folded content is `inert`, and a focused control hands the focus to the title. The optional `headerAction` sits outside the title button. An overlay opened from a section is rendered elsewhere, so it has to close itself when the section folds: `ColorControl` does this with `useEnclosingCollapsible`.

**Strip.** A shrunk island is the same element at a width of 44px. Its content keeps the full width and the surface clips it, so the section icons stay at the left edge and nothing reflows. Every section folds while the island is shrunk, and the titles and actions fade out. The stored folded state is untouched, so an island comes back as it was. A click on an icon runs `openSectionAtom` and highlights the section with a ring.

**Animation.** The width and the section heights animate with `SPRING_LAYOUT`. `primitives/Collapsible.tsx` is a fork of beui's `collapsible`, because the original gives the island its final height in the first frame and cuts off the sections that are still moving.

The state lives in `src/store/atoms/islands.ts`, see [`state.md`](./state.md) § Islands. `.` is the binding `islands.toggleAll` (`src/features/islands/bindings.ts`): it shrinks both islands, and opens both only when both are strips.

## Surface Hierarchy

The canvas area is a three-layer surface stack, outermost in:

```
┌── Page (bg-muted, dark: bg-background) ────┐
│                                             │
│  ┌── Artboard (bg-card, rounded-[28px]) ────┐
│  │  padding                                 │
│  │  ┌── Canvas (bg-card, <svg>, 528px) ───┐ │
│  │  │  viewBox = document.viewBox         │ │
│  │  │  1:1 with icon coordinate system    │ │
│  │  └─────────────────────────────────────┘ │
│  └──────────────────────────────────────────┘
│                                             │
└─────────────────────────────────────────────┘
```

| Layer        | Element | Surface token                            | Role                                                        |
| ------------ | ------- | ---------------------------------------- | ----------------------------------------------------------- |
| **Page**     | `<div>` | `bg-muted`, in dark mode `bg-background` | App background, darker than the Artboard in both themes.    |
| **Artboard** | `<div>` | `bg-card`                                | Frames the canvas with padding; same surface as the canvas. |
| **Canvas**   | `<svg>` | `bg-card`                                | The work area; shares the Artboard's surface.               |

Artboard and Canvas share `bg-card` and read as one raised surface; the surrounding Page is darker and sets it off. In dark mode `bg-muted` is lighter than `bg-card`, so the Page uses `bg-background` there. The single brightness step from Page to card frames the work area — no border or shadow is needed.

## Artboard

`src/features/canvas/Artboard.tsx`

The gesture-origin surface. A `<div>` that frames the canvas with padding. The **Canvas Input Dispatcher** (`src/features/canvas/input/`, see [`tools.md`](./tools.md) § Canvas Input Dispatcher) listens on it, captures the pointer on it and sets its cursor; the Artboard only mounts the dispatcher (`useCanvasDispatcher`). A press on the Artboard itself — the padding ring included — or inside the `<svg>` is a canvas press: Drag-to-Draw when a draw tool is active, Drag-to-Select (marquee) when Select is active. A press on chrome inside the Artboard never is. Coordinates map through the canvas CTM and are used unclamped; out-of-viewBox values in the padding produce off-canvas geometry, consistent with resize and move.

```
bg-card  rounded-[28px]  style.padding = ARTBOARD_PADDING  style.cursor from the active tool's cursor(state)
```

- **`bg-card`** — the same surface as the canvas `<svg>`, so the frame and the canvas read as one continuous raised surface against the darker page.
- **`rounded-[28px]`** — the Artboard is the only place with this radius. See [`design-tokens.md`](./design-tokens.md) → Radii.
- **Padding** — `ARTBOARD_PADDING` (`store/atoms/canvas.ts`), derived as `CANVAS_SIZE / 24`: one unit of a 24×24 icon, 22px. It is set inline so it follows the canvas size instead of repeating it.
- No border, no shadow.
- **Cursor** — `cursor(state)` of the active tool (`canvasCursorAtom`), set inline on the Artboard div so it covers the padding; the canvas SVG inherits it. Rect returns `crosshair`. Select returns `default`, and the handle's resize cursor while a handle is pressed or resizing, because the pointer capture on the Artboard hides the handle's own CSS cursor; in `idle` the handles' CSS cursors apply.

The Artboard creates the canvas ref and renders `CanvasStage` as its child, threading the ref as a prop. `CanvasStage` is a pure renderer of the `<svg>` and its layers — it owns no listener, no tool lookup, and no cursor.

The app shell mounts it in `App.tsx`:

```tsx
<Artboard />
```

## Pixel Grid

`src/features/canvas/PixelGrid.tsx`

A thin solid line at every integer position of the document viewBox, both edges included, rendered as the deepest layer inside the `<svg>`. Shapes with opaque fills occlude the lines; transparent fills let them show through. The grid is not data — it has no effect on the document model or export, and it ignores pointer events. It only shows the positions; placing shapes on them is the _Snap to Pixel Grid_ setting (`snapToPixelGridAtom`), which is on by default and which drawing, moving and resizing honour while it is on — see [`tools.md`](./tools.md) § Draw. The setting is toggled from the [Canvas Settings Bar](#canvas-settings-bar) or with `Shift+G`, and holding `G` during a draw, move or resize inverts it for the moment ([`tools.md`](./tools.md) § Hold G).

### Canvas size

The canvas is `CANVAS_SIZE` = 528 screen pixels wide and high (`store/atoms/canvas.ts`), so one unit of a 24×24 icon is exactly 22 pixels and every grid line falls on a whole pixel. At 512 a unit was 21.33 pixels and most lines fell between two pixels. The Artboard padding is one such unit (see [Artboard](#artboard)).

### Implementation

One `<path>` inside one `<g>`: a `M x minY V maxY` segment per vertical line and a `M minX y H maxX` segment per horizontal line. The DOM is two elements regardless of viewBox dimensions — O(1) nodes; only the path data grows.

```
<g class="text-foreground/12" pointer-events="none">
  <path data-testid="pixel-grid" d="M 0 0 V 24 … M 0 24 H 24"
        fill="none" stroke="currentColor"
        stroke-width="1 / scale" transform="translate(0.5 / scale, 0.5 / scale)" />
</g>
```

### Line width and half-pixel shift

Line widths are screen pixels. The stroke is 1 screen pixel, converted to viewBox units with `viewBoxScaleAtom` (screen pixels per unit), so it stays 1 pixel for any viewBox. A 1px line centred on a pixel boundary would straddle two pixels and blur, so the path is shifted by half a screen pixel right and down and each line fills exactly one pixel. The shift is display only: shapes, snapping, hit-testing and the viewBox don't change. The last row and column of lines therefore lie just outside the viewBox; the canvas SVG carries `overflow="visible"` so they render.

### viewBox subscription

The grid derives its path from the shared `viewBoxAtom` (`store/atoms/canvas.ts`) through a `selectAtom`, isolated from CanvasStage's other state. No custom comparator is needed: Immer keeps the `viewBox` array referentially stable across unrelated document mutations, so `selectAtom`'s default `Object.is` already suppresses spurious re-renders.

### Color

`text-foreground/12` (12 % foreground) inherited via `currentColor`. Works in both light and dark mode without per-theme overrides.

## Design Grid

`src/features/canvas/DesignGrid.tsx`

A built-in Lucide-style template for a 24×24 icon, shown in place of the Pixel Grid while `showDesignGridAtom` is on ([`state.md`](./state.md) § Design Grid). It is off on load. `CanvasStage` renders either grid, never both, from `designGridShownAtom`, which is only true for a viewBox of `0 0 24 24`: for any other viewBox the Pixel Grid stays, even with the setting on. Unlike the Pixel Grid it is drawn above every shape and the draft shape, so opaque fills don't hide it, and below the highlights, the selection bounding box and the resize handles. It sits inside a `<g pointer-events="none">`; it is not data, never exported (export prints the Icon, not the DOM) and shapes don't snap to it. It is one template, built as a component, not loaded from a file.

Parts in viewBox units, back to front (boxes are `x, y, width, height`):

| Part (`data-testid`)                                | Geometry                                       | Colour                            | Width | Opacity               |
| --------------------------------------------------- | ---------------------------------------------- | --------------------------------- | ----- | --------------------- |
| Fine grid lines (`design-grid-fine`)                | every integer position not a multiple of 4     | foreground                        | 1px   | 25 %                  |
| Major grid lines (`design-grid-major`)              | every multiple of 4, edges included            | foreground                        | 1px   | 50 %                  |
| Padding (`design-grid-padding`)                     | band between the 24×24 edge and `1, 1, 22, 22` | `--design-grid-padding`           | fill  | 35 % light, 15 % dark |
| Path Boundary (`design-grid-path-boundary`)         | `2, 2, 20, 20`, dashes 0.3 with gaps 0.2       | `--design-grid-path-boundary`     | 1.5px | 100 %                 |
| Axes (`design-grid-axes`)                           | both centre lines and both diagonals           | foreground                        | 1px   | 50 %                  |
| Keyline landscape (`design-grid-keyline-landscape`) | `2, 5, 20, 14`, radius 2                       | `--design-grid-keyline-landscape` | 1.5px | 100 %                 |
| Keyline portrait (`design-grid-keyline-portrait`)   | `5, 2, 14, 20`, radius 2                       | `--design-grid-keyline-portrait`  | 1.5px | 100 %                 |
| Keyline square (`design-grid-keyline-square`)       | `3, 3, 18, 18`, radius 2                       | `--design-grid-keyline-square`    | 1.5px | 100 %                 |
| Keyline circle (`design-grid-keyline-circle`)       | centre `12, 12`, radius 10                     | `--design-grid-keyline-circle`    | 1.5px | 100 %                 |
| Spacing Gauge (`design-grid-spacing-gauge`)         | centre `12, 12`, radius 1                      | `--design-grid-spacing-gauge`     | 1px   | 100 %, fill 25 %      |

- **Widths** are screen pixels, converted with `viewBoxScaleAtom` like the Pixel Grid's.
- **Half-pixel shift.** Grid lines, Path Boundary, axes, Keylines and Spacing Gauge carry the Pixel Grid's half-pixel shift right and down. The Padding is a fill on the unit edges and is not shifted.
- **Colours.** Grid lines and axes are `currentColor` under `text-foreground`, so they follow the theme. The fixed colours are scoped tokens ([`design-tokens.md`](./design-tokens.md) § Scoped Tokens), the same in both themes; only the Padding opacity differs per theme.
- **Shape counts.** Path Boundary and Keylines are `<rect>`s, like shapes. Every part carries a `data-testid` starting with `design-grid-`, so the shape selectors of the tests exclude them: `shapeElements()` in `src/test/artboard.tsx` takes only `<rect>`s without a test id, and `SHAPE_RECT_SELECTOR` in `e2e/helpers.ts` excludes `design-grid-*`.

## Canvas Settings Bar

`src/features/canvas/CanvasSettingsBar.tsx`

A small `bg-card` bar centred at the top of the window, in the row of the top bar (`role="toolbar"`, label "Canvas settings"). It holds settings for working on the canvas; the toolbar (centred at the bottom) chooses the tool and the right island edits the selection. `App` mounts it in `<main>` next to the Toolbar, **outside the Artboard**, so a press on it never reaches the dispatcher and never starts a gesture.

It holds two toggles. The first, **Snap to pixel grid**, is pressed on load because snapping is on by default: a `primitives/Button` (`variant="ghost"`, `size="icon"`) whose `pressed` prop follows `snapToPixelGridAtom`, so it exposes `aria-pressed` and takes the DS pressed styling while snapping is on. Its tooltip shows the label, `Shift+G` and "Hold G while dragging to turn it off" (`holdGHint`), ending in "to turn it on" while snapping is off. Clicking it and the `canvas.toggleSnapToPixelGrid` binding (`canvas/bindings.ts`) both call `toggleSnapToPixelGrid`, which flips the atom directly: no command, no _History Entry_, no shape change.

Next to it sits **Show design grid**, unpressed on load, built the same way with its own icon (`src/icons/DesignGrid.tsx`); `pressed` follows `showDesignGridAtom`. Its tooltip shows the label and `Shift+K`. Clicking it and the `canvas.toggleDesignGrid` binding both call `toggleDesignGrid`, which flips the atom directly. No tool captures `K`, so `Shift+K` works during a gesture too.

## Canvas-is-SVG Invariant

The Canvas is the `<svg>` element and is 1:1 with the icon coordinate system. Shape coordinates in the document model and shape coordinates in the DOM never diverge.

**Inside the SVG** (coordinate-space layers):

1. Pixel Grid (deepest, `pointer-events: none`; absent while the Design Grid is shown)
2. Document shapes (via `shapeIdsAtom` / `ShapeRenderer`)
3. Draft shape
4. Design Grid (`pointer-events: none`; only while shown)
5. Gesture-driven overlays (hover highlight, marquee highlight, selection overlay, marquee overlay)

**Outside the SVG** (app-space chrome):

- Artboard (gesture-origin `<div>`; the dispatcher listens on it and sets the cursor)
- Canvas Settings Bar and toolbar (outside the Artboard, in `<main>`)
- Islands (outside `<main>`)
- Future chrome: rulers, zoom HUD, pixel inspector

Chrome that frames or annotates the canvas mounts as a sibling or ancestor of the `<svg>` under the Artboard — never inside it. The Pixel Grid and the Design Grid are the only exceptions: they mark positions in the icon coordinate system, so they are drawn inside the `<svg>`. This keeps the SVG a pure projection of that coordinate system.

### The dispatcher decides what is canvas

The dispatcher's `pointerdown` listener runs in the capture phase on the Artboard, before any handler of the chrome, so a `stopPropagation()` in the chrome protects nothing. Instead the dispatcher treats a press as canvas only when `isCanvasTarget(target)` holds: the target is the Artboard `div` itself or lies inside the `<svg>` (`input/hitTest.ts`). Any other press inside the Artboard is chrome and is ignored entirely — no capture, no event, no stop (G-07). Canvas-is-SVG keeps chrome out of the `<svg>`, so new chrome is not canvas by default and needs no opt-out.

- **Interactive chrome** inside the Artboard needs nothing: its presses never reach a tool.
- **Non-interactive chrome** laid over the Artboard sets `pointer-events: none`, as the Pixel Grid does, so presses fall through to the canvas below.

### `overflow="visible"` soft invariant

The canvas SVG sets `overflow="visible"` so the Pixel Grid's last lines, shifted half a pixel past the viewBox edge, render in full. This means the canvas no longer acts as a hard clip rectangle for off-viewBox content. Several gesture flows do produce off-viewBox geometry — the marquee rect dragged past the edge, resize handles on edge-flush shapes, in-progress draw drafts, and padding-origin gestures (Drag-to-Draw or Drag-to-Select started in the Artboard padding) — and that geometry is intentionally left unclipped, spilling into the Artboard padding. Padding-origin coordinates map through the canvas CTM and are used unclamped. If a future feature needs hard clipping, apply a targeted `<clipPath>` on the affected layer rather than reverting `overflow`.

## Future Chrome

Placeholder for surfaces that annotate or frame the canvas without being part of the icon:

- **Rulers** — tick marks along the Artboard edges showing viewBox coordinates.
- **Zoom HUD** — current zoom level / viewport indicator.
- **Pixel inspector** — color and coordinate readout under the pointer.

All mount outside the `<svg>`, as siblings under the Artboard, respecting the Canvas-is-SVG invariant. Interactive chrome needs no opt-out (the dispatcher ignores presses outside the `<svg>`); non-interactive chrome over the canvas sets `pointer-events: none`. Add documentation for each here as it lands.
