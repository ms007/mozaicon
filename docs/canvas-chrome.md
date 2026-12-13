# Canvas Chrome

Static visual scaffolding around and inside the canvas. Gesture-driven overlays (selection, marquee, draft shapes) live in [`gestures.md`](./gestures.md).

## Surface Hierarchy

The canvas area is a three-layer surface stack, outermost in:

```
┌── Page (bg-muted) ─────────────────────────┐
│                                             │
│  ┌── Artboard (bg-card, rounded-xl) ────────┐
│  │  padding                                 │
│  │  ┌── Canvas (bg-card, <svg>, 528px) ───┐ │
│  │  │  viewBox = document.viewBox         │ │
│  │  │  1:1 with icon coordinate system    │ │
│  │  └─────────────────────────────────────┘ │
│  └──────────────────────────────────────────┘
│                                             │
└─────────────────────────────────────────────┘
```

| Layer        | Element | Surface token | Role                                                        |
| ------------ | ------- | ------------- | ----------------------------------------------------------- |
| **Page**     | `<div>` | `bg-muted`    | App background, muted neutral.                              |
| **Artboard** | `<div>` | `bg-card`     | Frames the canvas with padding; same surface as the canvas. |
| **Canvas**   | `<svg>` | `bg-card`     | The work area; shares the Artboard's surface.               |

Artboard and Canvas share `bg-card` and read as one raised surface; the surrounding Page (`bg-muted`) sets it off. The single brightness step muted → card frames the work area — no border or shadow is needed.

## Artboard

`src/features/canvas/Artboard.tsx`

The gesture-origin surface. A `<div>` that frames the canvas with padding. The **Canvas Input Dispatcher** (`src/features/canvas/input/`, see [`tools.md`](./tools.md) § Canvas Input Dispatcher) listens on it, captures the pointer on it and sets its cursor; the Artboard only mounts the dispatcher (`useCanvasDispatcher`). A press on the Artboard itself — the padding ring included — or inside the `<svg>` is a canvas press: Drag-to-Draw when a draw tool is active, Drag-to-Select (marquee) when Select is active. A press on chrome inside the Artboard never is. Coordinates map through the canvas CTM and are used unclamped; out-of-viewBox values in the padding produce off-canvas geometry, consistent with resize and move.

```
bg-card  rounded-xl  style.padding = ARTBOARD_PADDING  style.cursor from the active tool's cursor(state)
```

- **`bg-card`** — the same surface as the canvas `<svg>`, so the frame and the canvas read as one continuous raised surface against the `bg-muted` page.
- **`rounded-xl`** (10px) — the only DS-sanctioned use of this radius token. See [`design-tokens.md`](./design-tokens.md) → Radii.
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

## Canvas Settings Bar

`src/features/canvas/CanvasSettingsBar.tsx`

A small `bg-card` bar floating at the top left of the main area (`absolute top-3 left-3`, `role="toolbar"`, label "Canvas settings"). It holds settings for working on the canvas; the toolbar (left edge, vertically centred) chooses the tool and the properties panel edits the selection. `App` mounts it in `<main>` next to the Toolbar, **outside the Artboard**, so a press on it never reaches the dispatcher and never starts a gesture.

It holds one toggle today, **Snap to pixel grid**, pressed on load because snapping is on by default: a `primitives/Button` (`variant="ghost"`, `size="icon"`) whose `pressed` prop follows `snapToPixelGridAtom`, so it exposes `aria-pressed` and takes the DS pressed styling while snapping is on. Its tooltip shows the label, `Shift+G` and "Hold G while dragging to turn it off" (`holdGHint`), ending in "to turn it on" while snapping is off. Clicking it and the `canvas.toggleSnapToPixelGrid` binding (`canvas/bindings.ts`) both call `toggleSnapToPixelGrid`, which flips the atom directly: no command, no _History Entry_, no shape change.

## Canvas-is-SVG Invariant

The Canvas is the `<svg>` element and is 1:1 with the icon coordinate system. Shape coordinates in the document model and shape coordinates in the DOM never diverge.

**Inside the SVG** (coordinate-space layers):

1. Pixel Grid (deepest, `pointer-events: none`)
2. Document shapes (via `shapeIdsAtom` / `ShapeRenderer`)
3. Gesture-driven draft and overlay layers (draft shape, hover highlight, marquee highlight, selection overlay, marquee overlay)

**Outside the SVG** (app-space chrome):

- Artboard (gesture-origin `<div>`; the dispatcher listens on it and sets the cursor)
- Canvas Settings Bar (outside the Artboard, in the main area)
- Future chrome: rulers, zoom HUD, pixel inspector

Chrome that frames or annotates the canvas mounts as a sibling or ancestor of the `<svg>` under the Artboard — never inside it. This keeps the SVG a pure projection of the icon coordinate system.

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
