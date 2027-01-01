# Commands

Every user-visible mutation is a named, undoable operation dispatched through a write-only atom. The atoms these commands write are documented in [`state.md`](./state.md); the gesture system that defers pointer-driven mutations until `pointerup` is in [`gestures.md`](./gestures.md).

## Command Pattern

Commands are **write-only atoms**. They:

1. Compute the new state (icon, project, and/or selection)
2. Push a `HistoryEntry` onto the **active icon's** undo stack
3. Clear the active icon's redo stack

Steps 2 and 3 are skipped for a selection-only change while the active icon's redo stack is non-empty — see _Redo protection_ below.

History is kept **per icon** ([ADR 0002](./adr/0002-undo-history-per-icon.md)): every icon has its own undo and redo stack, and undo/redo only ever touch the active icon.

Three flavours fall out of the `createCommand` primitive: **icon-only** commands (e.g. `moveSelectionCommand`), **selection-only** commands (e.g. `clearSelectionCommand`), and **combined** commands (e.g. `addShapeCommand`, which creates a shape _and_ selects it as one atomic step). A fourth family — the **project-level icon commands** — lives outside `createCommand`; see _Icon Commands_ below.

### Command Template (`src/store/commands/createCommand.ts`)

```ts
import { atom } from 'jotai'
import { activeIconAtom } from '../atoms/project'
import { commitSelectionAtom, selectedIdsAtom } from '../atoms/selection'
import { isFrozenAtom } from '../atoms/gestures/registry'
import { activeHistoryAtom, pushHistoryEntryAtom } from '../atoms/history'
import type { Icon } from '@/types/shapes'

export type CommandResult = {
  icon?: Icon // omit to leave the active icon untouched
  selection?: string[] // omit to leave the selection untouched
}

export function createCommand<Payload>(
  label: string,
  apply: (icon: Icon, payload: Payload, selection: string[]) => CommandResult,
) {
  return atom(null, (get, set, payload: Payload) => {
    if (get(isFrozenAtom)) return // freeze: gesture in flight

    const beforeIcon = get(activeIconAtom)
    const selectionBefore = get(selectedIdsAtom)
    const result = apply(beforeIcon, payload, selectionBefore)

    const afterIcon = result.icon ?? beforeIcon
    const { changed: selChanged, ids: selectionAfter } = result.selection
      ? set(commitSelectionAtom, { ids: result.selection, doc: afterIcon })
      : { changed: false, ids: selectionBefore }

    const iconChanged = afterIcon !== beforeIcon
    if (!iconChanged && !selChanged) return // no-op on both axes

    // redo protection: selection-only while redo is available → written, not recorded
    if (!iconChanged && get(activeHistoryAtom).redo.length > 0) return

    if (iconChanged) set(activeIconAtom, afterIcon)

    // pushes onto beforeIcon.id's undo stack and clears its redo stack
    set(pushHistoryEntryAtom, beforeIcon.id, {
      label,
      before: beforeIcon,
      after: get(activeIconAtom),
      selectionBefore,
      selectionAfter,
    })
  })
}
```

Both `apply` and the history snapshot are **icon-scoped**: shape commands never see the Project, and the entry holds `before`/`after` snapshots of the active icon. Undo/redo write the snapshot back through the `activeIconAtom` lens, so an undo in one icon can never overwrite edits made in another.

Four things this primitive owns and no caller has to think about (plus the _Live Edit_ branch, see § Live Edit below):

- **Gesture freeze.** A dispatch while the canvas is _Frozen_ (a freezing draft is live: move, resize, draw, nudge) no-ops, regardless of flavour.
- **Selection normalisation.** Dedup + z-order sort + stale-id drop happens at the write boundary. Commands return any list; what lands in `selectedIdsAtom` is canonical.
- **No-op guard on both axes.** An idempotent selection write (same set, same order after normalisation) doesn't push history any more than a no-op document mutation does.
- **Redo protection** (Figma, [ADR 0002](./adr/0002-undo-history-per-icon.md)). A selection-only result pushes an entry and clears the active icon's redo stack **only when that redo stack is empty**. While it is non-empty, the selection is written (normalised) and nothing is pushed or cleared, so a click after an undo never destroys redo, and the next redo/undo pair behaves as if the click had not happened (redo restores the redone entry's `selectionAfter`, undo its `selectionBefore`). Commands that change the icon — including _Combined Commands_ — always push one entry and clear redo.

**Testing rule.** Every command must cover both of these. The canonical pattern lives in `src/store/commands/createCommand.test.ts`:

1. **Happy path** — dispatch with a valid payload, assert the axis (or axes) it claims to touch actually changed, assert it is one undo step, and assert that undo restores the icon and selection from before (and redo the ones after). Tests observe history through public atoms and the helpers in `src/test/history.ts` (`countUndoSteps`, `peekUndo`, …), never through the raw stacks.
2. **No-op invariant** — pick the variant that fits the command:
   - Icon-only commands: if `apply()` can return `{ icon: before }` for some payload (e.g. moving a missing id), dispatch that and assert the undo stack stays empty. If `apply()` structurally always changes the icon (e.g. `addShape` appending with a fresh ULID), prove the invariant that makes that the case — e.g. two dispatches yield shapes with distinct ids.
   - Selection-only commands: dispatch with the same selection that's already active (after normalisation) and assert the undo stack stays empty. Redo protection is covered once for all selection commands in `selectionRedoProtection.test.ts`; when testing it, don't use `countRedoSteps`/`peekRedo` after the unrecorded write — their round-trip check fails by design, because the write is not in history. Walk `redoCommand`/`undoCommand` directly instead.
   - Combined commands: cover both — e.g. `addShape` always pushes (new id ⇒ document and selection both change); `deleteShapesCommand` of a missing id is a full no-op.

Redo-stack clearing (and its exception for selection-only changes) is guaranteed by `createCommand` itself; individual command tests may repeat it as belt-and-suspenders but it isn't required.

### Example Command: Move Selection (`src/store/commands/moveSelection.ts`)

```ts
import { quantizeShape } from '@/lib/geometry/quantize'
import { translateShape } from '@/lib/geometry/translate'
import type { Icon } from '@/types/shapes'

import { createCommand } from './createCommand'

export type MoveSelectionPayload = {
  ids: string[]
  dx: number
  dy: number
}

export type SelectAndMovePayload = MoveSelectionPayload & {
  selection: string[]
}

function translateIcon(doc: Icon, { ids, dx, dy }: MoveSelectionPayload): Icon | undefined {
  if (ids.length === 0) return undefined
  if (dx === 0 && dy === 0) return undefined

  const idSet = new Set(ids)
  const nextShapes = doc.shapes.map((shape) =>
    idSet.has(shape.id) ? quantizeShape(translateShape(shape, dx, dy)) : shape,
  )

  const changed = nextShapes.some((s, i) => s !== doc.shapes[i])
  return changed ? { ...doc, shapes: nextShapes } : undefined
}

export const moveSelectionCommand = createCommand<MoveSelectionPayload>(
  'Move selection',
  (doc, payload) => ({ icon: translateIcon(doc, payload) }),
)

export const selectAndMoveCommand = createCommand<SelectAndMovePayload>(
  'Select and move',
  (doc, payload) => ({ icon: translateIcon(doc, payload), selection: payload.selection }),
)
```

Multi-shape on purpose: a single dispatch translates every shape in the _Move Set_ by the same `{ dx, dy }` and pushes one _History Entry_. The per-shape dispatch lives in `translateShape` (pure function in `lib/`), and `quantizeShape` rounds the result to 0.01, so the command stays generic. The Move Set is captured at gesture promotion and arrives here as `ids`; this command does not consult `selectedIdsAtom` itself. Its combined sibling `selectAndMoveCommand` takes `{ ids, dx, dy, selection }` and returns `{ icon, selection }`: the one entry a drag on an unselected shape commits (see [`gestures.md`](./gestures.md) § Drag-to-Move).

### Usage in a Component

Pointer-driven gestures follow the _Draft-then-commit_ pattern: every pointer frame updates the tool's state, the draft derives from it, and a single command commits on the `up` as a commit the tool returns. See [`gestures.md`](./gestures.md) and [`tools.md`](./tools.md).

```tsx
import { useSetAtom } from 'jotai'

import { moveSelectionCommand } from '@/store/commands/moveSelection'

function useCommitMove() {
  const moveSelection = useSetAtom(moveSelectionCommand)

  return (ids: string[], dx: number, dy: number) => {
    moveSelection({ ids, dx, dy })
  }
}
```

### Icon Commands (`src/store/commands/iconCommands.ts`)

The project-level commands operate on the `Project` itself — outside the icon-scoped `createCommand` contract — so they are built on `createProjectCommand`, a sibling factory next to `createCommand` (same file). An icon is treated as a file ([ADR 0002](./adr/0002-undo-history-per-icon.md)): adding, deleting and switching icons are not part of any icon's history, so `createProjectCommand` no longer snapshots, pushes or clears anything. Its remaining responsibilities are the **gesture freeze** and **closing an open _Live Edit_ with commit** (into the icon it began in, which is still active at that point); then it runs `run(get, set, payload)`. A command that does record history pushes its own entry onto the right icon's stack via `pushHistoryEntryAtom`.

- **`addIconCommand`** — appends a new empty icon (viewBox inherited from the active icon, default name `Icon ${nextIconNumber}`), bumps `nextIconNumber`, makes it active with an empty selection (`forgetSelectionAtom`). **No entry**; the new icon starts with empty stacks and undo inside it never removes it.
- **`switchIconCommand`** — sets `activeIconId` and restores the target icon's remembered selection, normalised against that icon (`recallSelectionAtom` drops ids of shapes that no longer exist). Navigation: **no entry**, and every stack — including redo — stays untouched. No-op when the target is already active or unknown.
- **`renameIconCommand`** — sets an icon's name. **One entry on the renamed icon's stack** (icon snapshots before/after; the selection on both sides is the renamed icon's remembered selection). No-op when unchanged; empty/whitespace names are guarded at the UI layer and fall back to the export naming default.
- **`deleteIconCommand`** — removes an icon, enforcing the **≥1 invariant** (no-op at one icon). When the deleted icon was active, the successor is the previous sibling — or the next sibling when the deleted icon was first — and the successor's remembered selection is restored. **No entry**; the deleted icon's stacks and remembered selection are discarded (`discardHistoryAtom`, `forgetSelectionAtom`), and since entries snapshot a single icon, no other icon's undo can bring back fragments of it. Like `deleteShapesCommand`, it evicts the `shapeAtom` family entries of the deleted icon's shapes. Because deletion is final, the Icons panel never dispatches it directly: the row's delete action opens a confirmation (`DeleteIconDialog`, built on the AlertDialog primitive) that names the icon and says it cannot be undone; "Cancel" is focused by default, Escape closes only the dialog (the canvas Escape ladder never sees it), an outside click does not dismiss it, and only "Delete" dispatches the command. Cancelling leaves the icon, its history and its selection untouched. The delete action is hidden when only one icon is left.

`nextIconNumber` lives on the Project (not derived from names) so a number is never reused after a delete. It is never rolled back: no history entry covers the project.

### Undo / Redo (`src/store/commands/historyCommands.ts`)

```ts
export const undoCommand = atom(null, (get, set) => {
  const { undo, redo } = get(activeHistoryAtom) // the active icon's stacks
  const entry = undo.at(-1)
  if (!entry) return
  set(activeIconAtom, entry.before) // icon snapshot back through the lens
  set(updateHistoryAtom, get(activeIconIdAtom), () => ({
    undo: undo.slice(0, -1),
    redo: [...redo, entry],
  }))
})
// redoCommand mirrors it with entry.after
```

The stacks live in a private map keyed by icon id in `history.ts`; `activeHistoryAtom` reads the active icon's pair, `pushHistoryEntryAtom(iconId, entry)` pushes and clears that icon's redo, `discardHistoryAtom(iconId)` drops an icon's stacks. `canUndoAtom`/`canRedoAtom` read `activeHistoryAtom`, so the undo/redo buttons and shortcuts reflect the icon being looked at.

Both meta-commands also close an open Live Edit with commit first, and restore selection via `restoreSelectionAtom` (`entry.selectionBefore` on undo, `entry.selectionAfter` on redo) — omitted above for brevity.

**History is frozen during an Active Gesture.** _All_ commands no-op while a freezing draft is live — a drag-to-draw, drag-to-move, resize or nudge (`get(isFrozenAtom)` is true) — document, selection, and combined alike — and `undoCommand`/`redoCommand` are frozen along with them. The marquee and the _Paint Preview Draft_ do not freeze, and neither does a press below the drag threshold: the freeze starts with the draft, so a field's blur commit triggered by the same press still lands. `isFrozenAtom` (the _Gesture Registry_'s view of the glossary's _Frozen_, see [`gestures.md`](./gestures.md)) is true while the _Active Gesture_ is a move, nudge, resize or draw ([`tools.md`](./tools.md)). The freeze lives in `createCommand` itself, not only in the meta-commands, so a stray background event (layers-panel click, `Cmd+A`, programmatic selection) can't yank state out from under the gesture. The pending change isn't in history yet — it only commits on `pointerup` via a single command — so rewinding mid-gesture would mix half-drafted UI state with a rewound document. To cancel a gesture, use Escape (separate mechanism). `canUndoAtom` and `canRedoAtom` fold in the same check, so the toolbar buttons grey out automatically.

History stacks are unbounded. Memory cost is bounded in practice by Immer's structural sharing — `before` and `after` reuse every unmodified shape sub-tree — and by the small size of typical icon documents. If long sessions become an observed problem, revisit with data rather than a preemptive cap.

The `label` field on `HistoryEntry` is currently consumed only by tests and dev tooling. When it surfaces in UI later (tooltip on the undo button, history panel, post-undo toast), labels will need an i18n migration — they are hardcoded English strings today.

## Live Edit (`src/store/commands/liveEdit.ts`)

A _Live Edit_ writes the active icon on every command while it is open and ends as at most one _History Entry_. It exists for numeric property fields (_Step Run_); pointer gestures keep their drafts. Why → [ADR 0001](./adr/0001-live-edits-write-the-document.md).

```ts
const end = set(beginLiveEditAtom) // opens; commits a Live Edit already open
set(setStrokeWidthCommand, 3) // writes the active icon, stacks untouched
set(setStrokeWidthCommand, 4)
end('commit') // one History Entry, or none if the icon is back at the base
```

`liveEditAtom` (next to the stacks in `history.ts`) holds `{ token, base, baseSelection, label }`: the active icon snapshot and selection at the start, and the label of the bound command (empty until the first command runs).

**The branch in `createCommand`.** After the gesture freeze, when a Live Edit is open and its label is empty or equal to the command's label, the command binds the label and runs `apply` against the **base icon** with the **base selection**. The result is written through the `activeIconAtom` lens: an unchanged icon resets the icon to the base by reference, so a net-zero run commits nothing. The returned `selection` is ignored, and neither stack is touched.

**Close rules.** Every one of these ends an open Live Edit with commit before it does its own work, so no foreign change is folded into a Live Edit's entry and nothing silently no-ops:

- a `createCommand` command with a different label (then runs on the normal path as its own entry),
- every `createProjectCommand` command (add, rename, delete, switch icon; project commands never take part) — so a Live Edit always commits into the icon it began in, before a switch,
- `undoCommand` and `redoCommand`,
- `beginLiveEditAtom` itself.

**Outcomes.** `'commit'`: if the active icon is the base by reference, nothing is recorded. Otherwise one entry is pushed onto the base icon's stack — `before` = base, `after` = current, `selectionBefore` = `selectionAfter` = base selection, the bound label — and that icon's redo is cleared. `'revert'`: the icon is set back to the base and both stacks stay as they were (redo survives).

**Stale end functions.** The end function is bound to the Live Edit it opened (by `token`). A second call, or a call after another close, does nothing — a late key-up cannot close a newer Live Edit.

**Not a gesture.** An open Live Edit does not block commands and is not part of `isFrozenAtom`, which stays the pointer and Nudge gate. Like every command, `beginLiveEditAtom` is frozen while the canvas is _Frozen_: it opens nothing and returns an end function that does nothing. `canUndoAtom` is true while it has changed the active icon (undo commits it first), and `canRedoAtom` is false then (the commit will clear redo).

**Invariant: payloads are cumulative.** Each command inside a Live Edit is computed from the base, so its payload must describe the whole change since the start. Absolute values (width 27, radius 4) satisfy this by nature. An increment payload (`+1`) cannot take part: three `+1` steps give base + 1, not base + 3. This is what makes a clamp reversible — stepping back past it recomputes from the unclamped original. Pinned in `liveEdit.test.ts`.

The example is `setBboxCommand` (`src/store/commands/setBbox.ts`), which the X, Y, W and H fields dispatch. Its payload is a whole target _Bbox_ per shape, and the command fits the stored shape into it with `fitShapeToBox`. Inside a Live Edit the stored shape is the base, so stepping W down to 0 and back up restores the shape, including one that scales its points, and commits nothing. A field that computed the finished shape from the current one could not recover from 0.

**Selection.** Commands inside a Live Edit leave the selection unchanged; this is pinned by a test, not a supported feature.

## Layer Reorder

Layer reorder — changing shape z-order via the Layers panel — is the first feature that combines a pure ordering core in `lib/` with thin intent commands that both return a re-normalised selection. The architecture separates the ordering math (pure, fully testable) from the undo/selection integration (commands).

### Pure ordering core (`src/lib/order/`)

Two modules, no React, no atoms:

- **`block.ts`** — block-insert operations. `moveBlockBefore(shapes, ids, beforeId)` removes the operating shapes (minus locked anchors) from their current positions and inserts them as a contiguous block before `beforeId` (`null` = append to end = front). `bringToFront(shapes, ids)` and `sendToBack(shapes, ids)` are convenience wrappers. All return `{ shapes, changed }` — the `changed` flag lets commands skip no-op history entries.
- **`reorderStep.ts`** — per-neighbor step. `reorderStep(shapes, selectedIds, direction)` walks the array (high-to-low for `'forward'`, low-to-high for `'backward'`) and swaps each movable shape past its nearest unselected neighbor. Locked shapes (even if selected) are fixed anchors and never move. A non-contiguous selection does _not_ collapse on a single step — each member moves independently relative to its own neighbor (Figma-style). Returns `{ shapes, changed }`.

### Intent commands (`src/store/commands/reorderShapes.ts`)

Two commands, deliberately separate rather than one overloaded payload:

- **`moveShapeBlockCommand`** `{ ids, beforeId }` — used by drag-to-reorder (drop) and the Shift bring-to-front / send-to-back shortcuts. Delegates to `moveBlockBefore`.
- **`reorderStepCommand`** `{ ids, direction }` — used by the single-step Cmd/Ctrl+] and Cmd/Ctrl+[ shortcuts. Delegates to `reorderStep`.

Both are **Combined Commands**: they return `{ icon, selection }` so one `HistoryEntry` atomically covers the new shape order _and_ a re-normalised selection. Re-normalisation (`normalizeSelection(ids, nextDoc)`) re-sorts the selected IDs by their new positions in the reordered shapes array, preserving the invariant that `selectedIdsAtom` is always z-order-sorted. Without this, undo would restore stale selection order and downstream derivations (multi-shape property panels, the selection bbox fold) would see the wrong sequence.

### Why Combined Command, not document-only + separate selection write

A document-only command would leave `selectedIdsAtom` holding the old z-order sort. A follow-up selection command would push a second `HistoryEntry`, making undo require two presses to revert one logical reorder. The Combined Command pattern (already used by `addShapeCommand` and `deleteShapesCommand`) solves both problems: one entry, both axes atomically consistent, one undo press.
