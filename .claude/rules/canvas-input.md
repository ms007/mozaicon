---
paths:
  - 'src/features/canvas/**'
  - 'src/features/toolbar/**'
---

# Canvas Input & Tools

Read @docs/tools.md before touching tools, tool state or canvas input — event
model, tool contract, transition applier and fragments in full.

## Non-negotiables

An invariant marked "enforced by ESLint" has a rule in `eslint.config.js`
(test files are exempt). All others are enforced by **review** (plus the named
tests or types). Review also covers what the lint rules don't catch:

- I1: handlers passed through a spread, and mouse or touch handlers.
- I3: a module-level `const` object or array that a reducer mutates, state in
  a closure, and DOM access through a value.

- **I1** Only the dispatcher registers pointer handlers on the canvas.
  `ShapeRenderer`, overlays and handles have no `onPointer*` props. Enforced by
  ESLint.
- **I2** No `stopPropagation` for routing on the canvas, the dispatcher's own
  listeners included. Enforced by ESLint.
- **I3** Tool reducers read only through `read` and change the store only
  through returned commits. No DOM, no store, no module variables. Enforced by
  ESLint.
- **I4** `gesture(state, read)` returns `null` exactly in `idle` and the
  press states. Gestures are derived from tool state, never written. Contract
  test per tool.
- **I5** A finished gesture (`down` to `up`, or first arrow `keydown` to last
  `keyup`) writes at most one history entry. Contract test.
- **I6** After `cancel` the shapes of the active icon are unchanged from before
  the gesture; the only commit allowed is at most one selection step setting
  the cancelled gesture's pending selection. Contract test.
- **I7** Every tool reducer matches on `state.s` with ts-pattern and ends in
  `.exhaustive()`. A catch-all is allowed only on the event level.
- **I8** New tools register only through `TOOL_REGISTRY`.
- **I9** The keyboard router is the only `keydown`/`keyup` listener. Enforced by
  ESLint.
- **I10** Only the dispatcher module (`src/features/canvas/input/`) writes
  `activeToolAtom` and the tool state atoms. Everything else calls
  `switchTool`.
- **I11** A tool reads the store for a gesture only at the transition that
  starts its draft and at the gesture's end. Press states hold pointer input
  only. Reducer test with a command between `down` and `drag-start`.

- **Snapping lives in the gesture fragment.** The dispatcher delivers raw
  points; the draw fragment snaps its start and end points, not the tool
  config. The setting is read at `drag-start` (a click: at the `up`) and kept
  for the gesture, and draft and commit use the same geometry function. See
  @docs/tools.md § Draw.
- **A snapped move snaps the Move Set's Bbox.** Its top-left corner, from the
  frozen ids at `drag-start` (never the selection bbox), goes through
  `snapDragPoint`; Shift's axis is chosen on raw values and stays exactly 0.
  Nudges never snap. See @docs/tools.md § Click and move.
- **A snapped resize snaps the dragged edge of the start Bbox.** Through
  `snapDragPoint`, in `computeResizeDraft` for draft and `up` alike; the fixed
  edge never moves. Shift's dominant axis is chosen on raw values. The
  minimum size lives only in `MIN_SNAPPED_SIZE`, applies to snapped resizes
  and the axes the handle changes, and never to the schema or the fields. See
  @docs/tools.md § Resize.
- **Holding `G` inverts snapping for the gesture.** Draw, move and resize
  capture `G` from the press on through `invertSnapCapturesKey` (key `g`/`G`
  or code `KeyG`, any Shift/Alt; never `Ctrl+G`/`Cmd+G`, never the marquee).
  The state holds `invertSnap`; effective snapping is the `drag-start`
  setting inverted while held, and the key events themselves update the
  draft. While drawing, `G` affects the end point only. See @docs/tools.md
  § Hold G.

Apply transitions only through `applyTransition` / `sendToolEvent`: state
first, then commits in order, then the one-shot compare.
