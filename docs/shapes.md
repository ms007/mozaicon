# Shape System

This document explains how shapes work and how to add a new shape type.

## Overview

A **shape** is a single drawable element in the document. All shapes share a common base (`id`, `name`, `visible`, `locked`, and the paint fields `fill` / `stroke` / `strokeWidth`) and add type-specific geometry. The `stroke` color field is the stroke on/off switch; `strokeWidth` persists independently as memory for re-enable. Full stroke data semantics → [`state.md`](./state.md) § Stroke Data Semantics.

Shapes are stored as a **discriminated union** in `src/types/shapes.ts`, keyed on `type`. This gives us:

- Exhaustive pattern matching (TS will complain if you miss a case)
- Zod runtime validation on load/paste/import
- A single place to see every shape the app supports

## The Shape Contract

Every shape must support these operations:

| Operation       | Where                                       | Required | Enforced by    |
| --------------- | ------------------------------------------- | -------- | -------------- |
| Schema          | `src/types/shapes.ts`                       | Yes      | starting point |
| Element tree    | `src/lib/svg/shapeElement.ts`               | Yes      | `tsc`          |
| Bounding box    | `src/lib/svg/bbox/`                         | Yes      | `tsc`          |
| Translate       | `src/lib/geometry/translate.ts`             | Yes      | `tsc`          |
| Fit to box      | `src/lib/geometry/fitShapeToBox.ts`         | Yes      | `tsc`          |
| Quantize        | `src/lib/geometry/quantize.ts`              | Yes      | `tsc`          |
| Materialize     | `src/store/commands/addShape.ts`            | Yes      | `tsc`          |
| Layer thumbnail | `src/features/layers/LayerThumbnail.tsx`    | Yes      | `tsc`          |
| Contract test   | `src/features/canvas/shapePipeline.test.ts` | Yes      | `tsc`          |
| Properties UI   | `src/features/properties/`                  | Yes      | review         |
| Drawing tool    | `src/features/toolbar/tools/`               | Optional | review         |

The `tsc` rows are exhaustive matches or records keyed by `Shape['type']`, so a missing entry fails `pnpm check` (see "Exhaustiveness" below). No other production file holds geometry code for a shape type: the gestures, the Gesture Registry, the commands over `fitShapeToBox` and the geometry fields work for a new type unchanged.

Hit testing needs no per-shape code: clicks land on the rendered SVG element via pointer events, and marquee selection intersects against the shape's bbox — both come for free once the element tree and bbox cases exist.

## Existing Shape Types

- **`rect`** — rectangle with a `corners` value object (see below). At render time the element seam (`chooseRectElement` in `src/lib/svg/rectElement.ts`) picks either a native `<rect>` or a `<path>` depending on the corners configuration. `DEFAULT_CORNERS` (all zeros, `rounded`, smoothing 0) is exported from the `corner-radius` module in `src/lib/geometry/`.

### The `corners` Value Object

Every rect carries a `corners` field with three sub-fields:

| Field       | Type                         | Description                                                                     |
| ----------- | ---------------------------- | ------------------------------------------------------------------------------- |
| `radii`     | `[tl, tr, br, bl]` (4-tuple) | Per-corner radius in viewBox units. Clamped to half the smaller side at render. |
| `style`     | `'rounded' \| 'smooth'`      | Corner interpolation mode. See _Corner Style_ in `docs/glossary.md`.            |
| `smoothing` | `0–100`                      | Superellipse blending factor; only takes effect when `style` is `'smooth'`.     |

Schema: `Corners` in `src/types/shapes.ts` (Zod). Types: `Corners`, `CornerStyle`, `Radii` via `z.infer<>`.

### Rect-vs-Path Routing

`chooseRectElement` decides which SVG element represents a rect on the canvas and in export:

| Condition                                    | Element  | Why                                                    |
| -------------------------------------------- | -------- | ------------------------------------------------------ |
| Uniform radii **and** style is `'rounded'`   | `<rect>` | Native `<rect rx>` is simpler and preserves semantics. |
| Non-uniform radii **or** style is `'smooth'` | `<path>` | Needs per-corner arcs or superellipse Bézier curves.   |

When the style is `'smooth'`, the smoothing value is forwarded to `cornerPath` to produce superellipse Bézier curves. When the style is `'rounded'`, smoothing is forced to 0 regardless of the stored value — switching from smooth back to rounded immediately produces arc-only corners. This routing is shared by the canvas renderer, the SVG export serializer, and the TSX codegen (via the element tree), so all three always agree on which element a rect becomes. See _Export Parity_ in `docs/export.md`.

## Adding a New Shape Type: Walkthrough

Let's add a `polygon` shape (N-point closed polyline).

### 1. Define the Schema

`src/types/shapes.ts`:

```ts
export const PolygonShape = ShapeBase.extend({
  type: z.literal('polygon'),
  points: z.array(Vec2).min(3), // at least a triangle
})

export const Shape = z.discriminatedUnion('type', [
  RectShape,
  PolygonShape, // <-- add here
])
```

That single addition to the union is what makes the exhaustiveness checks fire everywhere else. `tsc` now fails at every `match(shape)` that has no `{ type: 'polygon' }` branch before `.exhaustive()`, and at every record that has no `polygon` key. Walk through the compile errors. In production code, each one is a file you need to touch.

`tsc` also reports existing tests that read `x`, `width` or `corners` off a `Shape` without narrowing. Narrow on `type` there; don't loosen the schema or the assertion.

### 2. Add an Element Translation

`src/lib/svg/shapeElement.ts` — add a branch to `shapeToElement`:

```ts
.with({ type: 'polygon' }, (polygon) => {
  const points = polygon.points.map((p) => `${p.x},${p.y}`).join(' ')
  const paint = shapePaintAttrs(polygon)
  return { tag: 'polygon', attrs: { points, ...paint } }
})
```

The generic `ElementPrinter` in
`src/features/canvas/renderers/ElementPrinter.tsx` renders any
`ShapeElement` to JSX — no per-shape renderer component needed.
If your shape introduces a new SVG tag, extend the `ShapeElement` union
and add a `.with({ tag: … })` branch to `ElementPrinter`.

### 3. Bounding Box

`src/lib/svg/bbox/index.ts` (add a `bboxOf<Name>` helper next to `rect.ts` for anything non-trivial):

```ts
export function bboxOf(shape: Shape): Rect {
  return match(shape)
    .with({ type: 'rect' }, bboxOfRect)
    .with({ type: 'polygon' }, (polygon) => {
      const xs = polygon.points.map((p) => p.x)
      const ys = polygon.points.map((p) => p.y)
      const minX = Math.min(...xs)
      const minY = Math.min(...ys)
      return quantizeRect({
        x: minX,
        y: minY,
        width: Math.max(...xs) - minX,
        height: Math.max(...ys) - minY,
      })
    })
    .exhaustive()
}
```

**Round a Bbox you derive from points.** `max - min` drifts in floating point (`3.1999999999999993` for `3.2`), and the drift would reach the geometry fields and the contract test. A rect reads its own fields, which are already rounded.

### 4. Translate and Fit to Box (for Move, Resize and the Geometry Fields)

`src/lib/geometry/translate.ts`:

```ts
export function translateShape(shape: Shape, dx: number, dy: number): Shape {
  return (
    match(shape)
      .returnType<Shape>()
      // ...
      .with({ type: 'polygon' }, (polygon) => ({
        ...polygon,
        points: polygon.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      }))
      .exhaustive()
  )
}
```

`src/lib/geometry/fitShapeToBox.ts` gets the branch that maps the shape from its own bbox to a target box and leaves every non-geometric field unchanged. Resize uses it through `computeResizeDraft`, which also passes the axes that are flipped, and `setBboxCommand` uses it for the X, Y, W and H fields ([ADR 0004](./adr/0004-gestures-replace-whole-shapes.md)).

**The first point-based shape must read `flip`.** A rect ignores it, so the parameter exists only in the function's type: add it to the implementation, `(shape, to, flip) => …`. Nothing fails if you forget, the shape just doesn't mirror when a resize crosses its anchor. On an axis where its own bbox has size 0, a point-based shape only moves:

```ts
const fitAxis = (v: number, from: number, size: number, to: number, toSize: number, flip = false) => {
  if (size === 0) return to
  const t = (v - from) / size
  return to + (flip ? 1 - t : t) * toSize
}

// in fitShapeToBox
.with({ type: 'polygon' }, (polygon) => {
  const from = bboxOf(polygon)
  return {
    ...polygon,
    points: polygon.points.map((p) => ({
      x: fitAxis(p.x, from.x, from.width, to.x, to.width, flip?.x),
      y: fitAxis(p.y, from.y, from.height, to.y, to.height, flip?.y),
    })),
  }
})
```

### 5. Quantize and Materialize (Rounding and Creation)

`src/lib/geometry/quantize.ts` gets an exported `quantizePolygonShape(polygon): PolygonShape` that rounds the geometry to 0.01, and `quantizeShape` dispatches to it. The typed function exists for callers that read member fields after rounding.

`src/store/commands/addShape.ts` gets a default name in `DEFAULT_SHAPE_NAMES` and a branch in `materializeShape`, which turns an `AddShapePayload` into a finished shape. A branch fills the defaults first, because the quantize functions take a complete shape, then rounds. The rect branch also clamps given `corners` against the rounded size. `AddShapePayload` gains the new member by itself, with `id`, `name`, `visible` and `locked` optional. A type-specific optional field needs its own case in `PayloadOf`.

### 6. Layer Thumbnail

`src/features/layers/LayerThumbnail.tsx` has two matches: `withMinSize` keeps a shape without extent visible, `renderOutline` draws its outline without paint.

### 7. Properties UI

There are no per-shape editor components. `src/features/properties/PropertiesPanel.tsx` renders flat sections (`CornersSection`, `FillSection`, `StrokeSection`), each reading a derived selection atom and returning `null` when the selection holds no shape it applies to (`CornersSection` checks `hasRects` from `selectionCornerRadiiAtom`). Follow the same pattern for type-specific properties of the new shape:

- **Section** — `src/features/properties/<Name>Section.tsx`, wrapped in `PanelSection` with an `icon`, a `summary` for the folded state and a new id in `src/types/islands.ts`, rendered from `PropertiesPanel.tsx`. It reads a derived atom over `selectedShapesAtom` (e.g. `src/store/atoms/selection-corner-radii.ts`) that filters by `shape.type` and reports `MIXED` across a multi-selection.
- **Control** — a field component per value (`RadiusField.tsx`, `StrokeWidthField.tsx`) built from `NumberInput` (`src/components/NumberInput.tsx`) or `ColorControl.tsx`.
- **`commit*`** — a write-only atom (`commitCornerRadiusField.ts`, `commitFillColor.ts`) that dispatches the undoable command. Commands go through `createCommand`, see [`commands.md`](./commands.md).
- **`preview*`** — only for live previews, a write-only atom that writes the Paint Preview draft (`previewFillColor.ts`); number scrubbing uses `beginLiveEditAtom` instead.

`CornersSection.tsx` is the reference.

### 8. (Optional) Drawing Tool

If the shape is user-drawable, add a tool in `src/features/toolbar/tools/<name>.ts` and register it in the tool list in `src/features/toolbar/registry.tsx`. For drag-to-draw shapes, use the `createDragTool` factory (see [Drag-Tool Factory](#drag-tool-factory) below) — you only supply geometry math and a shape builder. Add the new id to `ToolId` (`src/features/toolbar/tools/types.ts`). Its `draw` and `nudge` gestures reach the canvas through the _Active Gesture_; no registry or adapter file changes. The `Tool` contract and the draw fragment are in [`tools.md`](./tools.md).

### 9. Tests

At minimum, add:

- `src/types/shapes.test.ts` — schema validation (valid + invalid inputs)
- `src/lib/svg/bbox/bboxOf.test.ts` — bbox correctness, and a rounded result for a bbox derived from points
- `src/lib/geometry/translate.test.ts` — translate preserves invariants
- `src/lib/geometry/fitShapeToBox.test.ts` — the result has the target bbox, other fields unchanged. For a point-based shape also **mirroring**: flip an asymmetric shape on x, on y and on both, and compare the points, because the bbox is the same with and without the flip. Cover an axis of size 0 too
- `src/lib/geometry/quantize.test.ts` — geometry rounded, other fields unchanged
- `src/store/commands/addShape.test.ts` — defaults and rounding of a created shape
- `src/lib/svg/shapeElement.test.ts` — element tree output (tag + attrs)
- `src/features/canvas/shapePipeline.test.ts` — the contract test: add a fixture to `FIXTURES` (size above 0 on both axes) and `PolygonShape.strict()` to `STRICT_SCHEMAS`. It runs create, move, nudge, resize and the geometry fields and checks schema and bbox, so it does not notice missing mirroring

### 10. Verify

```bash
pnpm check
```

If anything's missing, TypeScript or the tests will flag it. **Don't suppress errors with `as any` or `@ts-ignore`** — they're the safety net.

## Drawing Tools

Tools live in `src/features/toolbar/tools/<name>.ts` and produce new shapes on the canvas. The first one to land is `rect` (Drag-to-Draw with click-fallback). Future tools (circle, line, ellipse, pen, polygon) plug into the same registry.

### Drag-Tool Factory

Any tool whose interaction model is "press → drag → release to commit a shape" uses the **`createDragTool`** factory in `src/features/toolbar/tools/createDragTool.ts`. It returns a tool **reducer** (`Tool<DragToolState>`, whose `gesture` yields the `draw` and `nudge` cases) built from the draw fragment and the nudge fragment: states, thresholds, the derived draft, the commit and the cancel rule are documented in [`tools.md`](./tools.md) § Draw. New tools only provide a `DragToolConfig` with:

- **`toolId`** — the tool's `ToolId` (e.g. `'rect'`, `'ellipse'`)
- **`geometryFromDrag`** — pure function mapping `(start, end, modifiers)` to shape geometry
- **`clickFallbackGeometry`** — default geometry for a click (no drag)
- **`buildShape`** — converts geometry + style defaults into a shape payload

See `src/features/toolbar/tools/rect.ts` for a reference consumer (`rectConfig`, `rectTool`). The reducer's tests (`createDragTool.test.ts`) cover every edge of the draw fragment.

The Canvas Input Dispatcher feeds the reducer from the DOM: it hit-tests, applies the drag threshold, throttles moves and sends the cancels; the tool sets its cursor through `cursor(state)` and never learns whether it is one-shot (its `ToolDescriptor.mode` decides). The event model, the tool contract, the dispatcher and the cancel sources are in [`tools.md`](./tools.md).

### Modifiers

Drag-to-Draw tools read the modifiers of every pointer frame (`drag`) and of the release (`up`):

- **Shift** — constrain proportions (rect → square, line → 0/45/90).
- **Alt** — anchor at the center: down-point becomes the center, drag distance is the half-extent on each axis.
- **Shift + Alt** — combine (square from center).

Modifiers are re-evaluated on the next pointer frame; a modifier change without pointer motion does nothing. Click-fallback ignores modifiers.

### `geometryFromDrag`

Each tool exports a pure `geometryFromDrag(start, end, modifiers)` that maps the drag vector to its shape-specific geometry, including normalization of negative drags. Test it like any `lib/` function — pure, no DOM, no atoms.

For rect:

```ts
export function geometryFromDrag(
  start: Vec2,
  end: Vec2,
  modifiers: Modifiers,
): { x: number; y: number; width: number; height: number } {
  let dx = end.x - start.x
  let dy = end.y - start.y

  if (modifiers.shift) {
    const size = Math.max(Math.abs(dx), Math.abs(dy))
    dx = Math.sign(dx || 1) * size
    dy = Math.sign(dy || 1) * size
  }

  if (modifiers.alt) {
    return {
      x: start.x - Math.abs(dx),
      y: start.y - Math.abs(dy),
      width: Math.max(1, 2 * Math.abs(dx)),
      height: Math.max(1, 2 * Math.abs(dy)),
    }
  }

  return {
    x: Math.min(start.x, start.x + dx),
    y: Math.min(start.y, start.y + dy),
    width: Math.max(1, Math.abs(dx)),
    height: Math.max(1, Math.abs(dy)),
  }
}
```

### Draft rendering

`<DraftLayer>` in `src/features/canvas/` reads the `draw` case of the _Active Gesture_ and renders it via the same `ShapeRenderer` as committed shapes — identical fill, stroke, everything. The draft is rendered **after** the document shapes so it sits on top in z-order. WYSIWYG: the user sees exactly what `pointerup` will commit.

### Tools that aren't drag-based

Pen, polygon and other multi-click tools implement the same `Tool` contract directly: their own state union, their own fragments, drafts derived from their state. See [`tools.md`](./tools.md) § Add a Tool.

## Exhaustiveness

Every dispatch on `shape.type` uses ts-pattern's `match(...).exhaustive()`, as in the `bboxOf` and `translateShape` samples above. `.exhaustive()` only type-checks when every member of the union has a branch. Adding a shape type makes each `match(shape)` a compile error until it handles the new case. This is how we guarantee every shape supports every operation. Use `.returnType<Shape>()` when a branch returns an object literal, so the result is checked against the union instead of inferred from the branches.

`switch` is banned in `src/**` by an ESLint `no-restricted-syntax` rule. Never add a catch-all (`P._`, `.otherwise`) on `shape.type`, because it turns off the check. On other unions a catch-all is fine when the fallback does real work.

**Never cast away an exhaustiveness error.** If you see one after adding a shape type, TypeScript is telling you exactly which file needs an update.

## Shape ID Strategy

- IDs are ULIDs (via the `ulid` package) — sortable, collision-resistant, URL-safe.
- IDs are generated **once** at creation time and never change, even across copy/paste or undo/redo.

## Groups (planned, not implemented)

There is no `group` shape yet. The intended design: groups hold `childIds: string[]` (ids, never indices, so reordering is safe) and have no geometry. Their bbox is the union of child bboxes. When translating a group:

```ts
.with({ type: 'group' }, (group) => group) // children move by (dx, dy), the group's own data doesn't change
```

Moving a group must still land as one history entry. No batching helper exists yet; design one in `docs/commands.md` when groups arrive.

## Anti-Patterns

- ❌ **Don't add type-specific fields to `ShapeBase`.** If only one shape needs it, put it on that shape.
- ❌ **Don't branch on `type` inside components.** Dispatch to a renderer component instead.
- ❌ **Don't mutate shape objects.** Always return new ones (Immer handles this inside commands).
- ❌ **Never spread a `Rect` or partial geometry onto a `Shape`.** `{ ...shape, ...rect }` compiles for every member of the union, but a shape that stores points gains foreign fields and keeps its points. Only `fitShapeToBox` writes box geometry; go through it, or through `translateShape` for an offset.
- ❌ **Don't store derived data** (like bbox) in the shape. Compute it from geometry.
- ❌ **Don't skip the schema.** If a shape can exist at runtime, it must have a Zod schema — that's how we validate imports and pasted SVG.

## Importing External SVG (planned, not implemented)

There is no import yet. The intended design: parse pasted or imported SVG with `DOMParser`, walk the tree, validate against the Zod schemas and convert each element into our shape union. Elements without a matching shape type become `path` shapes.

This means: if you add a shape type that SVG doesn't natively have (e.g., `star`), you must also decide how it **exports** (likely as a `<path>`) and how it **imports** (likely stays as a `path` — we don't try to reverse-engineer stars from paths).
