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
  a draft, and are not in the registry — see
  `docs/adr/0001-live-edits-write-the-document.md`. Don't add a preview
  draft for a numeric field.
- **Gestures are derived from tool state.** A fragment describes its case of
  the _Active Gesture_ as data (`xGestureOf(state, read)`), `null` outside its
  gesture states. Never add a written draft or a `setDraft` effect for a tool
  gesture, and no cancel atom: a gesture clears when its tool gets `cancel`
  and returns to `idle`. Paint Preview is the only written draft. See
  @docs/tools.md.
- **Snapped drafts match their commit.** With Snap to Pixel Grid on, the
  draft already shows the snapped geometry and the `up` commits exactly it;
  the setting read at `drag-start` holds for the whole gesture, inverted
  while `G` is held — the `G` key events update the draft themselves. See
  @docs/tools.md § Draw, § Click and move and § Resize.
- **The registry decides per kind.** `src/store/atoms/gestures/registry.ts`
  derives the displayed bbox, `renderedShapeAtom` and `isFrozenAtom` from
  `activeGestureAtom` and the Paint Preview, each with an exhaustive `match`
  on `kind`. `canStartNudgeAtom` needs no `match`: any gesture or an open
  Paint Preview blocks a nudge. No adapter list, no precedence.
- **Commands freeze during a gesture.** Every dispatch no-ops while
  `isFrozenAtom` is true. Don't work around the freeze — commit on gesture
  end instead. The freeze follows the gesture, not the busy tool: a press
  below the threshold freezes nothing.
- **Geometry Overrides are whole shapes** (ADR 0004). The `resize` case
  carries finished shapes that replace the stored ones, in the preview and in
  the commit. Never merge a `Rect` into a shape. Only a gesture that freezes
  may carry them.
- **New gestures are fragments.** Write the gesture as a fragment of a tool
  (@docs/tools.md) whose case is an existing `ActiveGesture` kind; a new kind
  is added to the union and handled in every registry view.
- **The store never imports features** (ADR 0003). The active tool reaches it
  through `registerToolView`.
- **The gesture set is frozen at promotion.** Renderers and the displayed
  bbox key off `draft.ids`, never `selectedIdsAtom`.
- **Select-and-move is one undo step.** A drag on an unselected shape
  dispatches nothing before the drag; the pending selection, read at
  `drag-start`, rides on the `move` case (`selectedIdsAtom` shows it)
  and one `selectAndMoveCommand` commits on the `up`. Any cancel, below the
  threshold included, commits only the pending selection — the
  click-and-move fragment owns that rule, not the Escape ladder.
- **Paint-merging drafts override paint, not geometry.** Fill and stroke
  colour only — no `strokeWidth` override. The Paint Preview does not
  freeze — commands can commit while the draft is active. The close handler
  (Color Picker deliberate close) must clear the draft before dispatching
  the command so the undo step is clean.
