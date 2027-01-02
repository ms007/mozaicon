---
paths:
  - 'src/store/**'
  - 'src/features/canvas/**'
---

# Store & Canvas Architecture

Read @docs/state.md (atom design) and @docs/commands.md (command pattern)
before non-trivial changes here; @docs/gestures.md when touching gestures,
@docs/architecture.md for the system overview and rendering pipeline.

## Non-negotiables

- **All mutations go through commands.** Never call `set` on a primitive atom
  from a component. Dispatch via command atoms in `src/store/commands/`. Undo
  and redo depend on this — bypassing it silently breaks history.
- **Use the `createCommand` helper.** Don't write raw write-only atoms. The
  only exceptions are project-level icon commands (`createProjectCommand`)
  and the history meta-operations: `undoCommand`, `redoCommand`,
  `beginLiveEditAtom` and `closeLiveEditAtom`. A thin wrapper may delegate
  to a private `createCommand` atom for a side effect outside history, as
  `deleteShapesCommand` does to evict `shapeAtom` entries.
- **History is per icon** (ADR 0002). Entries snapshot one icon and go on
  that icon's stack; undo/redo touch only the active icon. Switching, adding
  and deleting an icon push no entry; deleting discards the icon's stacks,
  so the UI dispatches it only after the delete confirmation.
  See @docs/commands.md § Icon Commands.
- **Selection steps protect redo.** A selection-only result pushes an entry
  only while the active icon's redo stack is empty; otherwise it is written
  (normalised) without an entry and redo survives. Icon-changing commands
  always push one entry and clear redo. Enforced in `createCommand` — don't
  re-implement it per command. See @docs/commands.md § Command Template.
- **Close an open Live Edit first.** Any path that pushes a History Entry or
  rewinds history starts with `set(closeLiveEditAtom, 'commit')`, otherwise a
  foreign change folds into the Live Edit's entry. Only `createCommand`,
  `beginLiveEditAtom` and `closeLiveEditAtom` write `liveEditAtom`.
- **Live Edit payloads are cumulative.** A command that can run inside a Live
  Edit takes absolute values (width 27), never increments (`+1`): each call is
  computed from the base. See @docs/commands.md § Live Edit.
- **Never spread a `Rect` or partial geometry onto a `Shape`.** It compiles,
  but corrupts any shape that is not a rect. Only `fitShapeToBox` writes box
  geometry. See @docs/shapes.md § Anti-Patterns.
- **Every command needs tests:** at least one happy path and one no-op case.
- **The store does not import features:** `src/store/**` never imports
  `@/features/*` (ADR 0003). The active tool reaches the store through
  `registerToolView`. See @docs/architecture.md § Dependency Direction.
- **Never manipulate the SVG DOM imperatively.** No `ref.current.setAttribute`,
  no direct mutation. The DOM is a pure projection of atom state.

## Atom design

- Prefer many small, focused atoms over one large one. If a component
  re-renders when a sibling's data changes, the atom is too coarse — split it.
- **`atomFamily`** for per-shape atoms (property editors, fine-grained
  subscriptions).
- **One atom per shape on the canvas** — `CanvasStage` lists `shapeIdsAtom`
  and each `ShapeRenderer` subscribes only to `renderedShapeAtom(id)`.
- **Derived atoms** (`atom((get) => ...)`) for computed state. Don't
  recompute in components.
- **`atomWithImmer`** for atoms holding deep structures (the document tree).
- Selection lives in its own atom, never inside shape data. Writes are
  structurally sealed: the public `selectedIdsAtom` is read-only — dispatch
  `selectShapesCommand` / `toggleSelectionCommand` / `clearSelectionCommand`.
  It is remembered per icon (ADR 0002): `selectedIdsAtom` is the active
  icon's entry; switching restores the target's, normalised against it. See
  @docs/state.md § Selection Atom.
- **Snap to Pixel Grid is UI state.** `snapToPixelGridAtom` is session-local
  and on by default: not in the Project, no command, no History Entry, untouched by undo, redo
  and switching icons. See @docs/state.md § Snap to Pixel Grid.
- **The Design Grid setting is UI state too.** `showDesignGridAtom` is
  session-local and off by default, with the same rules; `CanvasStage` reads
  the derived `designGridShownAtom`. See @docs/state.md § Design Grid.
- **The theme is UI state too,** but persisted in `localStorage` (`themeAtom`).
  No command, no History Entry. See @docs/state.md § Theme.
- **Folded sections and shrunk islands follow the theme's rules**
  (`src/store/atoms/islands.ts`): persisted, no command, no History Entry.
  See @docs/state.md § Islands.
- **Evict `atomFamily` entries when their key dies.** A command that deletes
  a shape also calls `shapeAtom.remove(id)`, otherwise the family leaks.
- **Per-shape canvas components stay stateless** (undo can remount them).
  Park per-shape state in a separate id-keyed atom, not in React state.

## Debugging

- Inspect the `<svg>` element in devtools — it reflects atom state 1:1.
- Enable `<DevTools />` from `jotai-devtools` to watch atom values and updates.
- React Profiler shows unnecessary re-renders → usually a too-coarse atom.
