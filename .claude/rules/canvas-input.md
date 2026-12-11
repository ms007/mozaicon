---
paths:
  - 'src/features/canvas/**'
  - 'src/features/toolbar/**'
---

# Canvas Input & Tools

Read @docs/tools.md before touching tools, tool state or canvas input — event
model, tool contract, transition applier and fragments in full.

## Non-negotiables

Enforcement for every invariant below is **review** (plus the named tests or
types). No lint rule enforces them yet.

- **I1** Only the dispatcher registers pointer handlers on the canvas.
  `ShapeRenderer`, overlays and handles have no `onPointer*` props.
- **I2** No `stopPropagation` for routing on the canvas. The dispatcher's own
  stop for owned presses is a migration seam and goes with `owns()`.
- **I3** Tool reducers read only through `read` and change the store only
  through returned commits. No DOM, no store, no module variables.
- **I4** A tool in `idle` leaves every draft it derives `null`. Drafts are
  derived from tool state, never written. Contract test per tool.
- **I5** A finished gesture (`down` to `up`, or first arrow `keydown` to last
  `keyup`) writes at most one history entry. Contract test.
- **I6** After `cancel` the shapes of the active icon are unchanged from before
  the gesture; the only commit allowed is at most one selection step setting
  the cancelled gesture's pending selection. Contract test.
- **I7** Every tool reducer matches on `state.s` with ts-pattern and ends in
  `.exhaustive()`. A catch-all is allowed only on the event level.
- **I8** New tools register only through `TOOL_REGISTRY`.
- **I9** The keyboard router is the only `keydown`/`keyup` listener.
- **I10** Only the dispatcher module (`src/features/canvas/input/`) writes
  `activeToolAtom` and the tool state atoms. Everything else calls
  `switchTool`.
- **I11** A tool reads the store for a gesture only at the transition that
  starts its draft and at the gesture's end. Press states hold pointer input
  only. Reducer test with a command between `down` and `drag-start`.

Apply transitions only through `applyTransition` / `sendToolEvent`: state
first, then commits in order, then the one-shot compare.
