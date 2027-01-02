# Architecture

The system overview: how state, commands, rendering, and persistence fit together. The subsystem deep-dives live in their own docs:

- [`state.md`](./state.md) — data model (Zod schemas), atom graph, Project-vs-UI state categories
- [`commands.md`](./commands.md) — command pattern, `createCommand` / `createProjectCommand`, undo/redo, layer reorder
- [`gestures.md`](./gestures.md) — gesture registry, drafts, translation gestures, Escape priority
- [`tools.md`](./tools.md) — Canvas Input Dispatcher, Keyboard Router, tool reducers and gesture fragments

## Guiding Principles

1. **Atomic state, derived views.** Small focused atoms; composition via derived atoms.
2. **Mutations go through commands.** Every user-visible change is a named, undoable operation.
3. **React renders state.** No imperative DOM manipulation. The SVG is a pure function of atoms.
4. **Pure core, thin shell.** Geometry/path math lives in `lib/` as plain functions — testable without React.

## Layers

```
┌─────────────────────────────────────────────┐
│  UI Layer (features/*)                      │
│  - Canvas, Toolbar, Properties, Export      │
│  - Reads atoms, dispatches commands         │
│  - Canvas input → dispatcher → tool reducer │
├─────────────────────────────────────────────┤
│  Command Layer (store/commands/)            │
│  - Write-only atoms                         │
│  - Push onto the active icon's history      │
├─────────────────────────────────────────────┤
│  State Layer (store/atoms/)                 │
│  - Primitive atoms (document, selection)    │
│  - Derived atoms (shapesById, bbox, ...)    │
│  - atomFamily for fine-grained per-shape    │
├─────────────────────────────────────────────┤
│  Pure Core (lib/)                           │
│  - Geometry, path math, SVG serialization   │
│  - No React, no atoms, fully testable       │
└─────────────────────────────────────────────┘
```

## State at a Glance

`projectAtom` (the single Immer root) holds the whole `Project`; the `activeIconAtom` lens projects the active icon onto everything downstream (shapes, layers, bboxes, export). Selection lives in its own read-only atom written only through command seams; history is kept per icon — each icon has its own undo/redo stacks of icon snapshots, and undo/redo only touch the active icon ([ADR 0002](./adr/0002-undo-history-per-icon.md)). Schemas, atoms, and the Project-vs-UI split → [`state.md`](./state.md). How mutations and undo/redo work → [`commands.md`](./commands.md).

## Rendering the Canvas

Static visual scaffolding (surface hierarchy, Artboard, Pixel Grid, the Canvas-is-SVG invariant) is documented in [`canvas-chrome.md`](./canvas-chrome.md). Gesture-driven draft overlays are documented in [`gestures.md`](./gestures.md). This section covers how atoms project into DOM.

The canvas lists shape ids (`shapeIdsAtom`, which changes only on an add, a delete or a reorder) and each `ShapeRenderer` subscribes only to its own shape as rendered:

```tsx
export function CanvasStage() {
  const shapeIds = useAtomValue(shapeIdsAtom)
  return (
    <svg viewBox="0 0 24 24">
      {shapeIds.map((id) => (
        <ShapeRenderer key={id} id={id} />
      ))}
    </svg>
  )
}

// Re-renders ONLY when its own shape, or a gesture's effect on it, changes.
function StoredShapeRenderer({ id }: { id: string }) {
  const rendered = useAtomValue(renderedShapeAtom(id))
  // …the stored shape or its Geometry Override, with the paint preview on top, plus a move/nudge offset
}
```

`renderedShapeAtom(id)` lives in the _Gesture Registry_ ([`gestures.md`](./gestures.md)), so `ShapeRenderer` knows nothing about how drafts combine.

**Why this matters:** With 500 shapes, dragging one triggers one `<ShapeRenderer>` re-render — not 500.

## Dependency Direction

**The store does not import features:** `src/store/**` imports nothing from `@/features/*` ([ADR 0003](./adr/0003-store-does-not-depend-on-features.md)). Features import the store, never the reverse, so module initialisation does not depend on which file an entry point imports first. The active tool reaches the store through the tool view seam: `registerToolView(toolViewAtom)` in `src/main.tsx`, `src/test-setup.ts` and `.storybook/preview.ts`; a store read before registration throws. Store tests reach tools only through `src/test/` helpers and fixtures.

## Export Pipeline

```
activeIconAtom → serialize (features/export/serialize.ts) → SVGO → file-saver
```

- Serialization is a **pure function** of the document. No React, no atoms.
- SVGO runs in the browser (via `svgo` npm package).
- The SVGO config is fixed in `features/export/optimize.ts`; there are no user-facing export options. The only export state is `exportTargetAtom` and `allExportDisabledAtom` (`store/atoms/export.ts`).

Full pipeline, Export Parity invariant, and naming rules → [`export.md`](./export.md).

## Persistence

Only UI settings are kept across a reload, in `localStorage`: the theme, the folded sections and the shrunk islands ([`state.md`](./state.md) § Theme and § Islands). Persistence of the project is **designed for but not yet wired** (follow-up to PRD #219). The state is shaped so a thin persistence subscriber attaches to `projectAtom` without leaking storage concerns into commands:

- **IndexedDB** will store the project keyed by its id. No storage library is installed yet; `features/storage/` is an empty placeholder.
- Auto-save will be a Jotai effect atom that debounces writes on `projectAtom` changes (1s debounce).
- On app load, the stored project hydrates `projectAtom` via Zod validation — if the schema fails, we fall back to a blank single-icon project and log a warning.
- **Auto-save reacts to undo/redo like any other mutation.** `undoCommand` writes `projectAtom`, the debounce fires, the rewound state is persisted. Reload after an undo brings back the undone state; the history stacks themselves are session-local and start empty on reload. This means: undo survives reload, redo does not.

## Testing Strategy Per Layer

| Layer      | Test Type    | Example                                          |
| ---------- | ------------ | ------------------------------------------------ |
| `lib/`     | Vitest unit  | `translateShape(rect, 5, 5)` shifts `x`/`y` by 5 |
| Atoms      | Vitest       | Dispatch command → assert atom value             |
| Components | Vitest + RTL | Properties panel updates fill on input change    |
| Canvas     | Playwright   | Drag handle → shape moves → undo restores        |
| Export     | Vitest       | Snapshot test on serialized SVG                  |

## Performance Notes

- **Never read `projectAtom` or `activeIconAtom` in the canvas render path.** Always go through `shapeIdsAtom`, `renderedShapeAtom` or other derived atoms.
- **Avoid `produce` in derived atoms** — they should be pure reads.
- **Draft-then-commit for gestures.** Pointer moves update the active tool's state, and the draft derives from it; a single undoable command commits on the `up`. Per-frame commands would flood the undo stack. The dispatcher's Gesture Sampler throttles tool updates to ≤1 per frame — see [`tools.md`](./tools.md) and [`gestures.md`](./gestures.md).
- **SVGO is expensive.** It is loaded lazily via dynamic import (`optimize.ts`) and runs on the main thread. Move it into a Web Worker if export ever feels slow (> 100ms).

## Where to Start Reading the Code

If you're new to the codebase, read files in this order:

1. `src/types/shapes.ts` — the data model
2. `src/store/atoms/project.ts` — the root state and the active-icon lens
3. `src/store/commands/createCommand.ts` — the command pattern
4. `src/features/canvas/CanvasStage.tsx` — how rendering subscribes to atoms
5. `src/features/export/serialize.ts` — how state becomes SVG
