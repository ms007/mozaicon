---
paths:
  - 'src/features/canvas/**'
---

# Canvas Chrome

Read @docs/canvas-chrome.md before adding chrome around or inside the canvas.

## Non-negotiables

- **Canvas-is-SVG.** The `<svg>` is 1:1 with the icon coordinate system.
  Chrome that frames or annotates the canvas mounts outside the `<svg>` —
  as a sibling or ancestor under the Artboard — never inside it.
  The Pixel Grid and the Design Grid are the only exceptions.
- **The dispatcher decides what is canvas.** Only a press on the Artboard
  `div` itself or inside the `<svg>` is a canvas press (`isCanvasTarget`).
  Interactive chrome inside the Artboard needs no `stopPropagation()` — it is
  ignored. Non-interactive chrome laid over the Artboard sets
  `pointer-events: none` so presses fall through to the canvas.
- **Don't revert `overflow="visible"`.** Off-viewBox gesture geometry spills
  into the Artboard padding on purpose. If a feature needs clipping, apply a
  targeted `<clipPath>` on that layer.
- **One grid at a time, display only.** The Design Grid replaces the Pixel
  Grid while it is shown (viewBox `0 0 24 24` only), sits above every shape
  and below the selection overlay, ignores pointer events and is never
  exported. Every helper `<rect>` carries a `data-testid`, so shape counts
  can exclude it. See
  @docs/canvas-chrome.md § Design Grid.
- **Canvas settings live outside the Artboard.** The Canvas Settings Bar
  floats at the top left of the main area, so a press on it is never a
  canvas press. See @docs/canvas-chrome.md § Canvas Settings Bar.
