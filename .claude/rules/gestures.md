---
paths:
  - 'src/store/atoms/gestures/**'
  - 'src/features/canvas/**'
---

# Gestures

Read @docs/gestures.md before touching gesture code — registry, drafts,
samplers, and per-gesture mechanics in full.

## Non-negotiables

- **Draft-then-commit.** Pointer/key moves write the transient draft atom;
  exactly one command commits on `pointerup` / key-up. Never dispatch
  commands per frame. Exception: numeric property fields (geometry, stroke
  width, corner radius, Smoothing) step through a Live Edit (Step Run), not
  a draft, and have no adapter in the registry — see
  `docs/adr/0001-live-edits-write-the-document.md`. Don't add a preview
  draft for a numeric field.
- **Active Gesture iff draft atom is non-null.** The draft lifecycle is
  `null → populated → null`; at most one adapter is active at any time.
- **Commands freeze during a gesture.** Every dispatch no-ops while
  `isAnyGestureActiveAtom` is true. Don't work around the freeze — commit
  on gesture end instead.
- **New gestures go through the registry.** Write a `GestureAdapter` (draft
  atom + optional `displayBbox`) and insert it at the correct precedence
  position in `src/store/atoms/gestures/registry.ts`. Translation gestures
  use the `createTranslationGesture` factory.
- **The gesture set is frozen at promotion.** Renderers and `displayBbox`
  key off `draft.ids`, never `selectedIdsAtom`.
- **Select-and-move is one undo step.** A drag on an unselected shape
  dispatches nothing before the drag; the pending selection rides on the
  move draft (`selectedIdsAtom` shows it) and one `selectAndMoveCommand`
  commits on pointerup. Escape/pointercancel commit only the selection.
- **Paint-merging drafts override paint, not geometry.** Fill and stroke
  colour only — no `strokeWidth` override. The paint preview
  adapter (`paintPreviewAdapter`) uses `blocksCommands: false` — commands
  can commit while the draft is active. The close handler (Color Picker
  deliberate close) must clear the draft before dispatching the command so
  the undo step is clean.
