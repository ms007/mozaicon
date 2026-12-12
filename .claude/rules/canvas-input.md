---
paths:
  - 'src/features/canvas/**'
  - 'src/features/toolbar/**'
---

# Canvas Input & Tools

Read @docs/tools.md before touching tools, tool state or canvas input — event
model, tool contract, transition applier and fragments in full.

## Non-negotiables

I1 to I3 and I9 are **enforced by ESLint** (`eslint.config.js`). The rules
match syntax and imports, so review still covers what they can't see, such as
a handler passed through a spread or state in a closure. Enforcement for the
other invariants is **review** (plus the named tests or types).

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

Apply transitions only through `applyTransition` / `sendToolEvent`: state
first, then commits in order, then the one-shot compare.
