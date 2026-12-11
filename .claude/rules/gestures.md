---
paths:
  - 'src/store/atoms/gestures/**'
  - 'src/features/canvas/**'
---

# Gestures

Read @docs/gestures.md before touching gesture code — registry, drafts,
samplers, and per-gesture mechanics in full.

## Non-negotiables

- **Draft-then-commit.** Pointer/key moves update the tool's derived draft;
  exactly one command commits on `pointerup` / key-up. Never dispatch
  commands per frame. Exception: numeric property fields (geometry, stroke
  width, corner radius, Smoothing) step through a Live Edit (Step Run), not
  a draft, and have no adapter in the registry — see
  `docs/adr/0001-live-edits-write-the-document.md`. Don't add a preview
  draft for a numeric field.
- **Drafts are derived from tool state.** A tool's draft is a derived atom
  over its state atom, registered read-only in the registry, and `null`
  outside its fragment's states. Never add a written draft or a `setDraft`
  effect for a tool gesture, and no cancel atom: a draft clears when its
  tool gets `cancel` and returns to `idle`. Paint Preview is the only
  written draft. See @docs/tools.md.
- **Active Gesture iff draft atom is non-null.** The draft lifecycle is
  `null → populated → null`; at most one adapter is active at any time.
- **Commands freeze during a gesture.** Every dispatch no-ops while
  `isAnyGestureActiveAtom` is true. Don't work around the freeze — commit
  on gesture end instead. The freeze follows the drafts, not the busy tool:
  a press below the threshold freezes nothing.
- **New gestures are fragments.** Write the gesture as a fragment of a tool
  (@docs/tools.md), then give its derived draft a read-only `GestureAdapter`
  (draft atom + optional `displayBbox`) at the correct precedence position in
  `src/store/atoms/gestures/registry.ts`.
- **The gesture set is frozen at promotion.** Renderers and `displayBbox`
  key off `draft.ids`, never `selectedIdsAtom`.
- **Select-and-move is one undo step.** A drag on an unselected shape
  dispatches nothing before the drag; the pending selection, read at
  `drag-start`, rides on the derived move draft (`selectedIdsAtom` shows it)
  and one `selectAndMoveCommand` commits on the `up`. Any cancel, below the
  threshold included, commits only the pending selection — the
  click-and-move fragment owns that rule, not the Escape ladder.
- **Paint-merging drafts override paint, not geometry.** Fill and stroke
  colour only — no `strokeWidth` override. The paint preview
  adapter (`paintPreviewAdapter`) uses `blocksCommands: false` — commands
  can commit while the draft is active. The close handler (Color Picker
  deliberate close) must clear the draft before dispatching the command so
  the undo step is clean.
