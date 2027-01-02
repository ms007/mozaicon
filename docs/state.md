# State

The data model and the Jotai atom graph: schemas, the project/icon lens, selection, history, and the Project-vs-UI state split. The command layer that mutates this state is documented in [`commands.md`](./commands.md); the system overview lives in [`architecture.md`](./architecture.md).

## State Shape

### Types (`src/types/shapes.ts`)

```ts
import { z } from 'zod'

const ShapeBase = z.object({
  id: z.string(), // stable, ULID
  name: z.string(),
  visible: z.boolean(),
  locked: z.boolean(),
  fill: z.string().optional(),
  stroke: z.string().optional(),
  strokeWidth: z.number().optional(),
})

export const Corners = z.object({
  radii: Radii, // [tl, tr, br, bl], clamped to half the smaller side at render
  style: CornerStyle, // 'rounded' | 'smooth'
  smoothing: z.number().min(0).max(100), // shape-wide squircle amount
})

export const RectShape = ShapeBase.extend({
  type: z.literal('rect'),
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  corners: Corners,
})

export const Shape = z.discriminatedUnion('type', [RectShape])
export type Shape = z.infer<typeof Shape>

// One designable unit (formerly "Document" — term retired, see docs/glossary.md)
export const Icon = z.object({
  id: z.string(),
  name: z.string(),
  viewBox: z
    .tuple([z.number(), z.number(), z.number(), z.number()])
    .default((): ViewBox => [...DEFAULT_VIEWBOX]),
  shapes: z.array(Shape),
})
export type Icon = z.infer<typeof Icon>

// The top-level container: many icons, one active
export const Project = z.object({
  id: z.string(),
  icons: z.array(Icon),
  activeIconId: z.string(),
  // monotonic default-name counter — "highest ever assigned + 1", never reused
  nextIconNumber: z.number().int().positive(),
})
export type Project = z.infer<typeof Project>
```

## Core Atoms

### Project Atom & Active-Icon Lens (`src/store/atoms/project.ts`)

```ts
import { atom } from 'jotai'
import { atomWithImmer } from 'jotai-immer'
import { selectAtom } from 'jotai/utils'
import type { Icon, Project, Shape } from '@/types/shapes'

// Root atom — the whole project. The single Immer root; only written by commands.
export const projectAtom = atomWithImmer<Project>({
  id: 'proj-1',
  icons: [{ id: 'icon-1', name: 'Icon 1', viewBox: [...DEFAULT_VIEWBOX], shapes: [] }],
  activeIconId: 'icon-1',
  nextIconNumber: 2,
})

// Read/write lens onto project.icons[activeIconId]. Shape commands and canvas
// subscriptions operate on "the active icon" without knowing the Project exists.
export const activeIconAtom = atom(
  (get): Icon => {
    const project = get(projectAtom)
    const icon = project.icons.find((i) => i.id === project.activeIconId)
    if (!icon) throw new Error(`activeIconId "${project.activeIconId}" not found`)
    return icon
  },
  (_get, set, update: Icon | ((draft: Icon) => void)) => {
    set(projectAtom, (draft) => {
      const idx = draft.icons.findIndex((i) => i.id === draft.activeIconId)
      if (idx === -1) throw new Error(`activeIconId "${draft.activeIconId}" not found`)
      if (typeof update === 'function') update(draft.icons[idx])
      else {
        draft.icons[idx] = update
        draft.activeIconId = update.id
      }
    })
  },
)

// Derived: the active icon's shapes array
export const shapesAtom = atom(
  (get) => get(activeIconAtom).shapes,
  (_get, set, shapes: Shape[]) => {
    set(activeIconAtom, (draft) => {
      draft.shapes = shapes
    })
  },
)

// The canvas list: shape ids, re-emitted only on an add, a delete or a reorder.
// Each ShapeRenderer then subscribes to renderedShapeAtom(id) on its own.
export const shapeIdsAtom = selectAtom(shapesAtom, (shapes) => shapes.map((s) => s.id), idsEqual)

// Feeds the Icons panel: id + name per icon, nothing else.
export const iconListAtom = atom((get) =>
  get(projectAtom).icons.map((i) => ({ id: i.id, name: i.name })),
)
export const activeIconIdAtom = atom((get) => get(projectAtom).activeIconId)

// Per-shape lookup. atomWithImmer keeps unchanged shapes referentially
// stable, so .find() returns the same reference when other shapes mutate.
// Jotai's Object.is check then suppresses notification to subscribers of
// unaffected ids — which is what makes selectedShapesAtom cheap below.
export const shapeAtom = atomFamily((id: string) =>
  atom((get) => get(shapesAtom).find((s) => s.id === id)),
)
```

Switching the active icon swaps the entire editable canvas: every atom downstream of `activeIconAtom` (shapes, layers, bboxes, export) re-projects onto the new icon. The lens is the seam that kept the multi-icon change mechanical — ~60 call-sites renamed `documentAtom` → `activeIconAtom` without behavioral change.

`atomFamily` comes from `jotai-family` (the `jotai/utils` export is deprecated and slated for removal in Jotai v3).

### Selection Atom (`src/store/atoms/selection.ts`)

```ts
import { atom } from 'jotai'
import { activeIconIdAtom, shapeAtom } from './project'

// Module-private — the only writable atom for selection state, keyed by icon id.
const selectionsByIconAtom = atom<ReadonlyMap<string, string[]>>(new Map())

// Module-private lens onto the active icon's entry.
const activeSelectionAtom = atom(
  (get) => get(selectionsByIconAtom).get(get(activeIconIdAtom)) ?? EMPTY,
  (get, set, ids: string[]) => set(rememberSelectionAtom, get(activeIconIdAtom), ids),
)

// Public: read-only. A direct set() fails to compile. A select-and-move's
// pending selection (on the move case) shows until the gesture commits.
export const selectedIdsAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  return (
    (gesture?.kind === 'move' ? gesture.draft.selection : undefined) ?? get(activeSelectionAtom)
  )
})

// Derived: the actual selected Shape objects. Subscribes only to the
// per-id atoms — mutating an unrelated shape doesn't re-run this.
export const selectedShapesAtom = atom((get) => {
  const ids = get(selectedIdsAtom)
  return ids.map((id) => get(shapeAtom(id))).filter((s) => s !== undefined)
})

export const hasSelectionAtom = atom((get) => get(selectedIdsAtom).length > 0)
```

**Writes are structurally sealed.** `selectedIdsAtom` is a read-only derived atom; a direct `set()` on it fails to compile. The backing per-icon map and its writers are module-private; the only paths into the active icon's selection are two exported write seams:

- `commitSelectionAtom` — normalises (dedup, z-order, stale-ID drop), compares to prior value, writes only on change. Used by `createCommand`.
- `restoreSelectionAtom` — writes verbatim without normalisation. Used by undo/redo to restore a snapshot.

**Selection is remembered per icon** ([ADR 0002](./adr/0002-undo-history-per-icon.md)) for the session. Both seams above write the active icon's entry; the visible selection is always the active icon's. The icon commands manage the other entries through two more seams: `recallSelectionAtom` (switch, and the successor after a delete) re-normalises an icon's remembered selection against that icon so ids of shapes that no longer exist drop silently, and `forgetSelectionAtom` (add, delete) empties an icon's entry. `rememberedSelectionAtom` reads any icon's entry (rename records it in its _History Entry_). None of these push an entry or touch a stack.

`selectShapesCommand` (replace), `toggleSelectionCommand` (additive shift+click), and `clearSelectionCommand` (Escape / background click) each push at most one `HistoryEntry`: none for an unchanged selection, and none while the active icon's redo stack is non-empty (redo protection, see [`commands.md`](./commands.md) § Command Template). They enforce two invariants on every write: IDs are deduplicated, and the array is sorted by z-order (position in the active icon's `shapes`). The stale-id filter inside `selectedShapesAtom` stays as defense-in-depth — the primary mechanism that keeps selection consistent across history is the snapshot, not the filter.

If a future surface needs "which shape did the user click first" (e.g. an Align anchor), that's its own atom — don't smuggle the meaning into list position.

### History Atom (`src/store/atoms/history.ts`)

```ts
import { atom } from 'jotai'
import type { Icon } from '@/types/shapes'

export type HistoryEntry = {
  label: string // e.g. "Move shape", "Rename icon"
  before: Icon
  after: Icon
  selectionBefore: string[]
  selectionAfter: string[]
}

export type IconHistory = { undo: HistoryEntry[]; redo: HistoryEntry[] }

// Module-private: one undo/redo pair per icon id, session-local.
const historiesAtom = atom<ReadonlyMap<string, IconHistory>>(new Map())

export const activeHistoryAtom = atom(/* the active icon's pair, or empty */)
export const pushHistoryEntryAtom = atom(/* (iconId, entry): push undo, clear redo */)
export const updateHistoryAtom = atom(/* (iconId, fn): used by undo/redo */)
export const discardHistoryAtom = atom(/* (iconId): drop a deleted icon's stacks */)

export const liveEditAtom = atom<LiveEdit | null>(null) // { token, base: Icon, baseSelection, label }

// Both flags fold in the gesture check: while an Active Gesture runs, history
// is frozen and the toolbar's undo/redo buttons grey out automatically. An open
// Live Edit that changed the active icon counts as undoable and blocks redo, because
// undo and redo commit it first.
export const canUndoAtom =
  atom(/* active icon's undo non-empty or Live Edit changed, and no gesture */)
export const canRedoAtom =
  atom(/* active icon's redo non-empty, Live Edit unchanged, and no gesture */)
```

`liveEditAtom` is the slot for the open _Live Edit_; it is written only by `beginLiveEditAtom` / `closeLiveEditAtom` (`src/store/commands/liveEdit.ts`) and by `createCommand`. Mechanics → [`commands.md`](./commands.md) § Live Edit.

**History is per icon** ([ADR 0002](./adr/0002-undo-history-per-icon.md)). An icon is treated as a file: each has its own undo and redo stack, keyed by icon id. `before`/`after` snapshot one icon, and undo/redo write it back through the `activeIconAtom` lens, so an undo in one icon can never overwrite edits made in another. `undoCommand`/`redoCommand` and `canUndoAtom`/`canRedoAtom` act on the active icon's stacks only. Switching icons is navigation — no entry, no stack touched, the target's remembered selection comes back; adding and deleting an icon push no entry, and deleting discards the icon's stacks. Renaming an icon is one entry on that icon's stack. Immer structural sharing keeps unchanged shapes referentially stable between snapshots.

### Per-Shape Atoms (`atomFamily`)

When a UI surface (e.g. a single shape's property editor) cares about one shape but nothing else, subscribing to `projectAtom` or `shapesAtom` re-renders on every unrelated change. `shapeAtom` (defined in `project.ts` above) gives you one stable atom per shape id — two editors looking at the same shape share a subscription.

**Lifecycle.** `atomFamily` caches per key. When a shape is deleted, the entry stays in the cache until you evict it — call `shapeAtom.remove(id)` from the same command that removes the shape, otherwise the family leaks.

**Undo after delete reuses the id, not the atom.** Once the delete command has called `shapeAtom.remove(id)`, an undo that restores the same shape creates a _new_ atom on the next read. Undo can also remount a `ShapeRenderer` (a delete-and-restore of the same id). The convention that makes this safe: **`ShapeRenderer` and any per-shape canvas component stays stateless.** If a future renderer needs local state (entrance animation, inline-edit cursor, hover-driven affordance), park that state in a separate id-keyed atom — not in React component state.

`shapeAtom` powers `selectedShapesAtom`; reach for it directly when you need keyed lookup outside the canvas list (e.g. a property panel bound to a single shape). The canvas list itself uses `shapeIdsAtom` and `renderedShapeAtom(id)`.

## State Categories: Project vs UI

Atoms in the store fall into two categories with different mutation rules:

**Project state** (`projectAtom`): the icons being edited, plus which one is active. Mutations must go through commands. Shape-level commands reach it through the `activeIconAtom` lens and are undoable in that icon; icon-level commands (`src/store/commands/iconCommands.ts`) write the project directly — only rename is undoable (in the renamed icon); add, delete and switch are not history steps. Because deleting an icon cannot be undone, the Icons panel asks for confirmation first (see [`commands.md`](./commands.md) § Icon Commands).

**UI state** (`activeGestureAtom`, `paintPreviewDraftAtom`, `hoveredShapeIdAtom`, `colorSlotsAtom`, `snapToPixelGridAtom`, `showDesignGridAtom`, `themeAtom`, …): transient interaction state and settings. Only `themeAtom` and the two island atoms (§ Islands) survive a reload. Features may write the written ones (`paintPreviewDraftAtom`, `hoveredShapeIdAtom`, `colorSlotsAtom`, `snapToPixelGridAtom`, `showDesignGridAtom`, `themeAtom`) directly — no command, no history entry; the _Active Gesture_ is derived from tool state and read-only ([`tools.md`](./tools.md)). UI state is **not** restored by undo/redo.

**Tool state** is UI state with one writer: the Canvas Input Dispatcher module (`src/features/canvas/input/`, I10). `activeToolAtom` (`activeTool.ts`) is a read-only `ToolId` atom, default `'select'`, over a module-private writable atom; everything else calls `switchTool(store, id)`, which cancels a busy tool first. Each tool's typed state atom (`toolStateAtom(tool)`, `applyTransition.ts`) is read-only outside the module and written only by the transition applier. The _Active Gesture_ is derived from the active tool's state atom through the registered tool view, never written. See [`tools.md`](./tools.md).

**Selection is the exception.** `selectedIdsAtom` is UI state by lifecycle (session-local, not persisted by export or save), but every effective change to it is itself a Figma-style Undo step — click shape A, then click shape B, then `Cmd+Z` restores the selection to A without touching the icon. The exception is Figma's redo protection: while the active icon's redo stack is non-empty a selection-only change is written without an entry and redo survives (see [`commands.md`](./commands.md) § Command Template). Selection therefore lives on the _same_ history stack as the active icon's edits. The public `selectedIdsAtom` is read-only — its backing atom is module-private. The only write paths are `commitSelectionAtom` (normalising, used by `createCommand`), `restoreSelectionAtom` (verbatim, used by undo/redo) and, for the icon commands, `recallSelectionAtom` / `forgetSelectionAtom`. This is a structural guarantee, not a convention. A `HistoryEntry` snapshots both axes (`before`/`after` for the icon, `selectionBefore`/`selectionAfter` for selection); a _Selection-Command_ leaves the icon axis untouched (`before === after`), a _Combined Command_ moves both atomically.

Consumers of selection still filter stale ids against the per-shape atoms as defense-in-depth (`selectedShapesAtom` already does this), but the primary mechanism that keeps selection consistent across history is the snapshot, not the filter.

If any other UI atom ever wants in on undo/redo, the bar is high: justify it against the principle that history's job is to roll back the _document_ and the _semantic context that drove each mutation_, nothing else.

## Stroke Data Semantics

Every shape carries optional `stroke` (color string) and `strokeWidth` (number) fields on the base schema. Their interplay:

- **`stroke` is the on/off switch.** An absent `stroke` field (or the defense-in-depth sentinel `'none'`) means "no stroke". Commands never write `'none'` — they delete the field.
- **`strokeWidth` persists independently.** Removing a stroke deletes `stroke` but keeps `strokeWidth` as memory for re-enable. A width without a color has no visual effect.
- **Adding a stroke** writes `stroke: '#000'` and, where no width exists yet, `strokeWidth: 2`. The color command (`setStrokeColorCommand`) activates stroke-less shapes — setting a color implicitly adds the stroke. The width command (`setStrokeWidthCommand`) does **not** activate — it only stores the remembered width.

### Selection-Stroke Atom

`selectionStrokeAtom` (`src/store/atoms/selection-stroke.ts`) derives a summary from the selected shapes:

| Field      | Value                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| `presence` | `'none'` / `'some'` / `'all'` — tri-state of how many selected shapes have an active stroke   |
| `color`    | The uniform stroke color, or `MIXED` when selected stroked shapes disagree                    |
| `width`    | The uniform stroke width among stroked shapes, or `MIXED` (a missing width counts as `MIXED`) |

The Stroke Section reads this atom to decide header actions ("+"/"-") and control visibility.

### Selection-Fill Atom

`selectionFillAtom` (`src/store/atoms/selection-fill.ts`) derives a fill summary from the selected shapes:

| Field      | Value                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------- |
| `presence` | `'none'` / `'some'` / `'all'` — tri-state of how many selected shapes have an active fill |
| `color`    | The uniform fill color, or `MIXED` when selected filled shapes disagree                   |

Unlike the stroke summary, there is no width dimension. Presence is strict: a shape counts as filled only when `fill` is defined and not `'none'`. The Fill Section reads this atom for header actions and control visibility, mirroring the Stroke Section pattern.

**Fill on/off differs from stroke.** SVG's initial `fill` is black, so a no-fill shape must export `fill="none"` explicitly — omitting the attribute would render black, not stroke-only. Both an absent `fill` and the sentinel `'none'` therefore resolve to `fill="none"` in `shapePaintAttrs`, and `removeFillCommand` writes `'none'` rather than deleting the field (the opposite of `removeStrokeCommand`, whose absence already means "no stroke"). New shapes from the draw tool seed an explicit `fill` (`styleDefaultsAtom`, currently `#cccccc`).

### Color Slots

`colorSlotsAtom` (factory: `createColorSlotsAtom` in `src/store/atoms/colorSlots.ts`) holds ten color slots shared across all paint channels (stroke, fill, etc.): slot 1 starts as `#000000`, the rest empty. **Color Slots are session-local UI state** — written directly, not through commands, not undoable, not persisted. After undo the shape color reverts but the slots keep their colors, by design.

The atom is channel-neutral by design: every `ColorControl` instance receives it as a prop, so stroke and fill pickers share the same palette. The factory `createColorSlotsAtom` exists for tests or future per-channel overrides but the default export is the single shared instance.

### Snap to Pixel Grid

`snapToPixelGridAtom` (`src/store/atoms/snapToPixelGrid.ts`) is the _Snap to Pixel Grid_ setting, a session-local boolean, `true` by default, so the first shape drawn after opening Mozaicon already lands on the grid. It is UI state: not part of the Project, written directly without a command, no _History Entry_, untouched by undo, redo and switching the active icon, not persisted. Tools read it through `read` at the `drag-start` and keep it for the gesture (I11); a click with a draw tool reads it at the `up`; see [`tools.md`](./tools.md) § Draw.

### Design Grid

`showDesignGridAtom` (`src/store/atoms/designGrid.ts`) is the setting that shows the _Design Grid_, a session-local boolean, `false` by default. Like _Snap to Pixel Grid_ it is UI state: not part of the Project, written directly without a command (`toggleDesignGrid`), no _History Entry_, untouched by undo, redo and switching the active icon, not persisted. The derived `designGridShownAtom` is what `CanvasStage` reads: true only while the setting is on and the viewBox is `0 0 24 24`, so any other viewBox keeps the Pixel Grid; see [`canvas-chrome.md`](./canvas-chrome.md) § Design Grid.

### Theme

`themeAtom` (`src/store/atoms/theme.ts`) holds the choice of the theme switch: `'light'`, `'dark'` or `'system'`, which is the default. It is UI state with the rules of the two settings above, except that it is persisted: `atomWithStorage` keeps it in `localStorage` under `mozaicon:theme`, and an unknown stored value counts as `'system'`. The atom reads the storage when it mounts. `followTheme` (`src/store/followTheme.ts`) turns the choice into the `dark` class on `<html>`; see [`design-tokens.md`](./design-tokens.md) § Theme Mechanics.

### Islands

`src/store/atoms/islands.ts` holds two persisted lists: `foldedSectionsAtom` (`mozaicon:folded-sections`) with the ids of the folded sections, and `shrunkIslandsAtom` (`mozaicon:shrunk-islands`) with the islands shown as a strip. Both are empty by default. They are UI state with the rules of the theme: not in the Project, no command, no _History Entry_, and an unknown stored value counts as empty. Unlike the theme they read the storage when the atom is created (`getOnInit`), so the first render already has the stored state and nothing animates on load. Components change them through `toggleSectionAtom`, `toggleIslandAtom`, `toggleAllIslandsAtom` and `openSectionAtom`. See [`canvas-chrome.md`](./canvas-chrome.md) § Islands.
