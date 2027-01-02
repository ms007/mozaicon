# Testing

This document describes how we test Mozaicon: what to test where, patterns for SVG-specific assertions, and the golden-file approach for export.

## Testing Philosophy

- **Test at the lowest layer where the logic lives.** A pure geometry function doesn't need a Playwright test.
- **Prefer many fast tests over few slow ones.** Unit tests run in milliseconds; e2e tests run in seconds.
- **Golden files for SVG output.** Don't hand-write expected SVG strings — generate, review once, commit.
- **Components: test the logic, not the markup.** See Layer 3.
- **No snapshot-spam.** Only snapshot when the output is stable and meaningful (export, not component markup).

## The Testing Pyramid

```
         ┌─────────────┐
         │  Playwright │   canvas interactions, drag, export flow
         └─────────────┘
       ┌─────────────────┐
       │  Component (RTL)│   property editors, toolbar, dialogs
       └─────────────────┘
    ┌───────────────────────┐
    │   Atom / Command      │   store logic, undo/redo, selection, tools
    └───────────────────────┘
  ┌─────────────────────────────┐
  │   Pure lib/ (Vitest)        │   geometry, path math, serialize
  └─────────────────────────────┘
```

## Layer 1: Pure Functions (`lib/`)

These are the easiest and highest-value tests. Every function in `lib/` should have tests.

Cover the happy path, edge cases (zero, negatives), and invariants (idempotence, round-trips). Reference: `src/lib/geometry/quantize.test.ts`. Per-shape dispatchers such as `bboxOf` (`src/lib/svg/bbox/bboxOf.test.ts`) get one case per shape type.

## Layer 2: Atoms and Commands

Test store logic in isolation using Jotai's `createStore`.

### Pattern: Testing a Command

Every command has at least a happy-path and a no-op test. Condensed from `src/store/commands/moveSelection.test.ts`:

```ts
import { createStore } from 'jotai'
import { describe, it, expect } from 'vitest'
import { activeIconAtom } from '../atoms/project'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { moveSelectionCommand } from './moveSelection'

function makeStore(shapes: Shape[] = []) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon(shapes))
  return store
}

describe('moveSelectionCommand', () => {
  it('moves a rect by dx/dy', () => {
    const store = makeStore([makeRect({ id: 'r1', x: 10, y: 10, width: 20, height: 20 })])

    store.set(moveSelectionCommand, { ids: ['r1'], dx: 5, dy: 7 })

    const icon = store.get(activeIconAtom)
    expect(icon.shapes[0]).toMatchObject({ x: 15, y: 17 })
  })

  it('is one undo step back to the old position', () => {
    const store = makeStore([makeRect({ id: 'r1', x: 10, y: 10 })])
    store.set(moveSelectionCommand, { ids: ['r1'], dx: 5, dy: 5 })
    expect(countUndoSteps(store)).toBe(1)
    expect(peekUndo(store).icon.shapes[0]).toMatchObject({ x: 10, y: 10 })
  })

  it('is a no-op for unknown id', () => {
    const store = makeStore([])
    store.set(moveSelectionCommand, { ids: ['nonexistent'], dx: 5, dy: 5 })
    expect(countUndoSteps(store)).toBe(0)
  })
})
```

### Pattern: Testing Undo/Redo

```ts
it('round-trips through undo/redo', () => {
  const store = makeStore([
    /* initial state */
  ])
  const before = store.get(projectAtom)

  store.set(moveSelectionCommand, { ids: ['r1'], dx: 10, dy: 10 })
  const after = store.get(projectAtom)
  expect(after).not.toEqual(before)

  store.set(undoCommand)
  expect(store.get(projectAtom)).toEqual(before)

  store.set(redoCommand)
  expect(store.get(projectAtom)).toEqual(after)
})
```

### History in Tests

**Rule: no raw stacks in tests.** No test reads or writes the per-icon stacks in `history.ts`. Assert history through behaviour: `canUndoAtom` / `canRedoAtom`, and the state after `undoCommand` / `redoCommand`. The stack representation is free to change without rewriting tests.

`src/test/history.ts` is the only test code that knows the stack internals:

| Helper                                | Use                                                                                                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resetHistory(store)`                 | Clear undo and redo after setup, so the test starts from "nothing to undo".                                                                                |
| `seedSelection(store, ids)`           | (`@/test/seedSelection`) Select via `selectShapesCommand`, then `resetHistory`.                                                                            |
| `seedRedoStep(store)`                 | Put one no-op step on the redo stack, e.g. to check that a command clears redo.                                                                            |
| `countUndoSteps` / `countRedoSteps`   | How many undo/redo steps are reachable. Walks undo/redo to the end and back, so it replaces "pushes exactly one entry".                                    |
| `peekUndo(store)` / `peekRedo(store)` | `{ project, icon, selection }` one step back/forward, then restores the current state. Replaces checks on an entry's `before`/`selectionBefore` and so on. |
| `readState(store)`                    | The same `{ project, icon, selection }` for the current state.                                                                                             |

Translating old stack assertions without weakening them:

- "pushes exactly one entry" → `countUndoSteps(store)` is 1, and `peekUndo` (or an explicit undo) shows the previous state.
- `selectionBefore` / `before` → `peekUndo(store).selection` / `.icon`. `selectionAfter` / `after` → the state right after the command (or `peekRedo` after an undo).
- Labels are asserted only where behaviour depends on them (Live Edit merging).

The walking helpers throw while a Gesture is active (undo is frozen) or a Live Edit is open (undo would commit it). End the Gesture first, or assert through `canUndoAtom` there. They also throw if the undo/redo round trip does not land on the state they started from.

### Tool Reducers

A tool is a reducer over its state ([`tools.md`](./tools.md)), so its logic is tested without React or DOM: send `CanvasEvent`s against a real Jotai store and assert the tool state, the derived drafts and the store. `src/test/toolEvents.ts` builds the events (`down`, `dragStart`, `drag`, `up`, `hover`, `keyDown`, `keyUp`, `cancel`) and `drive(tool, store)` sends them through the transition applier (`sendToolEvent`). One test per edge of the state diagram, with the inventory row ID in its name (`it('S-34: …')`). References: `src/features/toolbar/tools/select.test.ts`, `createDragTool.test.ts`.

- **Contract.** `src/features/toolbar/tools/toolContract.test.ts` runs I4 to I6 over every tool in `TOOL_REGISTRY`, with hand-written and `fast-check` event sequences. A new tool is picked up without a new test.
- **Drafts in store and component tests.** A test that needs a live gesture puts a tool into it with a fixture in `src/test/fixtures/`: `seedDraw`, `seedMove`, `seedResize`, `seedMarquee`, `seedNudge`. Each activates its tool with `switchTool` first, so the seed is the _Active Gesture_. Gestures are derived, so there is nothing to write; `src/test/gestureViews.ts` reads one case of the Active Gesture, and `driveActive` in `src/test/toolEvents.ts` drives the active tool the way the dispatcher does. Store tests reach tools only through these helpers (ADR 0003).
- **Snapping is on by default.** A test that expects fractional pointer results sets `snapToPixelGridAtom` to `false` in its setup; seeded fixtures already carry `snap: false`. Snapped behaviour has its own `*.snap.test.ts` files next to each fragment.
- **Dispatcher.** `src/features/canvas/input/dispatcher.test.ts` drives `attachCanvasDispatcher` with DOM events and an injected `FrameScheduler`.

## Layer 3: Components

**Rule: test the logic, not the markup.** A component test earns its place by covering what the component _decides_: what a user action changes in the store, what state it shows, what it enables or disables. Assert **observable behavior** (store state changed, text appeared, control disabled), never implementation details (which atom was called) or markup (element nesting, class names, DOM structure). A test that breaks when the markup is restyled but the behaviour is unchanged is a wrong test. Don't chase coverage on markup-only components.

Use `@testing-library/react` with a Jotai `Provider` wrapping tests.

`renderWithStore(ui, seed?)` in `src/test/renderWithStore.tsx` renders inside a fresh store, runs the optional `seed` on it first, and returns the store with the RTL result. `renderHookWithStore` is the same for hooks. Drive the UI with `userEvent`; `src/features/properties/PropertiesPanel.test.tsx` is the reference.

### Artboard Harness

Canvas input is characterized through the rendered Artboard with real pointer and key events, not through the hooks behind it. `src/test/artboard.tsx` holds the shared harness:

| Helper                                     | Use                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renderArtboard(seed?, beside?, options?)` | Renders the Artboard plus the canvas and toolbar shortcuts in a fresh store, and `beside` (e.g. the Properties panel) next to it. Mocks the CTM, pointer capture and animation frames, and returns `down`/`move`/`up`/`cancel`/`fire` helpers. `options.bindings` adds shortcut bindings; `options.shortcutsAround` mounts the shortcut listener (the Keyboard Router) around the Artboard as `App` does. |
| `firePointer(el, type, init?)`             | Dispatches a `PointerEvent` (primary button, `pointerId` 1 by default).                                                                                                                                                                                                                                                                                                                                   |
| `mockCapture(el)`                          | Replaces `setPointerCapture` / `releasePointerCapture` / `hasPointerCapture` with spies.                                                                                                                                                                                                                                                                                                                  |
| `mockScreenCTM(svg, scale?)`               | `getScreenCTM` as a pure scale (`CTM_SCALE` 2), so client `(20, 20)` is viewBox `(10, 10)` exactly.                                                                                                                                                                                                                                                                                                       |
| `mockAnimationFrames()`                    | Queues `requestAnimationFrame` callbacks. `flush()` runs one frame, `pending()` counts queued ones (the Gesture Sampler throttle).                                                                                                                                                                                                                                                                        |
| `findTooltip(frames)`                      | In `src/test/findTooltip.ts`. Waits for a tooltip and runs the mocked frames it needs for its position.                                                                                                                                                                                                                                                                                                   |
| `pressKey(key)`, `setVisibility`           | `keydown`+`keyup` on `window`; a `visibilitychange` to the given state.                                                                                                                                                                                                                                                                                                                                   |

Characterization tests carry the row ID of the input spec in their name, e.g. `it('R-05: click below the threshold draws a 4x4 rect at the click point')`. The reference is `src/features/canvas/Artboard.draw.test.tsx`.

A dispatch across a feature seam counts as observable behavior: `ExportSection` calling `performExport(doc, target)` _is_ the component's contract. Mock the seam module and assert the call — what happens behind the seam (filenames, pipeline, downloads) is verified in that module's own tests (`performExport.test.ts`), not re-tested through the component.

### Story Tests

Every story runs in Chromium and fails on an axe violation (`a11y.test: 'error'` in `.storybook/preview.ts`). Run them with `pnpm exec vitest run --project=storybook`.

- **Open overlays in `play`.** axe checks the page as `play` leaves it. End with the overlay open, and wait for the final styles of its opening animation. `Popover.stories.tsx` is the reference.
- **One story per theme.** An overlay renders into the body, so it needs a story with `globals: { theme: 'light' }` and one with `'dark'`. The `beforeEach` in `preview.ts` sets the class, because the effect of the theme decorator does not run in story tests.
- **A pass can mean "not checked".** axe reports a colour it cannot determine as incomplete, and an incomplete result does not fail the story. `clip-path` causes this. For a new overlay, put low-contrast text in the open panel once and check that the story fails.

## Layer 4: Export / Golden Files

SVG export is where snapshot testing shines — the output is deterministic and meaningful.

### Golden File Pattern

`src/features/export/__fixtures__/plain-rect.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="none"/></svg>
```

`src/features/export/serialize.test.ts` (trimmed):

```ts
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { serializeIcon } from './serialize'

function loadFixture(name: string) {
  return readFileSync(resolve(__dirname, '__fixtures__', name), 'utf-8').trim()
}

describe('serializeIcon', () => {
  it('serializes a single rect', () => {
    const icon = makeIcon([makeRect({ id: 'r1', x: 2, y: 2, width: 20, height: 20 })])
    expect(serializeIcon(icon)).toBe(loadFixture('plain-rect.svg'))
  })
})
```

### What to Cover in Export Tests

- Each shape type in isolation
- Combined icon with multiple shape types
- Style serialization (fill, stroke, dash arrays)
- Empty icon
- Very small numbers (precision)
- SVGO-optimized vs unoptimized output

## Layer 5: End-to-End (Playwright)

Reserve Playwright for flows that cross boundaries: real browser, real pointer events, real file downloads.

Every critical user journey has at least one e2e test.

One spec per flow, e.g. `e2e/drag-to-draw.spec.ts`, `e2e/drag-to-move.spec.ts`, `e2e/export-svg.spec.ts`. Shared selectors and pointer helpers live in `e2e/helpers.ts`.

### Playwright Conventions

A few setup-specific gotchas that bite every new spec:

- **Mod shortcuts use `Control`, never `ControlOrMeta` or `Meta`.** The app resolves `mod` from the browser's reported platform (`src/features/shortcuts/match.ts`), not from the host OS. `devices['Desktop Chrome']` sets a Windows user agent, so the page sees `Windows` on every host and `mod` is Ctrl. `ControlOrMeta` follows the host OS instead and becomes Meta on macOS, which the app rejects. Press `Control+z`.
- **Always activate the tool first.** `activeToolAtom` is a `ToolId` and starts as `'select'`. Tools like `rect` are one-shot — they switch back to Select after one drag. A direct pointerdown on empty canvas with Select active starts a marquee, not a draw. Use the `activateRectTool(page)` helper in `e2e/helpers.ts` (presses `r`) before any canvas pointer interaction that's meant to draw, and re-activate it between successive draws.
- **Snap to Pixel Grid is on at load.** Pointer results land on integers. To aim at an exact fractional viewBox position use `viewBoxToClient` / `dragInViewBox`; for free placement press `Shift+G` (or click `snapToggle(page)`) before the gesture.
- **Use the keyboard, not the toolbar button.** Tool palette buttons may move; keyboard shortcuts are stable.

## SVG-Specific Testing Tips

### Parse, Don't String-Match

When validating SVG structure, parse it — string comparison is fragile. There is no in-house parse module yet; use `DOMParser` directly:

```ts
it('produces valid SVG', () => {
  const output = serializeIcon(icon)
  const doc = new DOMParser().parseFromString(output, 'image/svg+xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 24 24')
  expect(doc.querySelectorAll('rect, path')).toHaveLength(3)
})
```

String comparison is fine for golden files (where we control every byte) but not for assertions about structure.

### Numeric Precision

SVG coordinates are floats. Use `toBeCloseTo` for computed values:

```ts
expect(bbox.width).toBeCloseTo(10.0, 5)
```

Only assert exact equality when the math is integer (explicit input values, no transforms).

## Running Tests

```bash
pnpm test              # Vitest watch mode
pnpm test run          # Single run (CI-style)
pnpm test:e2e          # Playwright headless
pnpm test:e2e --headed # Watch it happen
pnpm test:e2e --ui     # Playwright UI mode
```

## Anti-Patterns

- ❌ **Don't test Jotai itself.** `useAtomValue` works. Test what YOU wrote.
- ❌ **Don't use `waitFor` without a reason.** If you need it in a unit test, the code is probably doing something async that should be explicit.
- ❌ **Don't mock the store.** Use a real `createStore()` with seeded state — it's just as easy and far more realistic.
- ❌ **Don't snapshot React component trees.** They're noisy and break on trivial changes. Snapshot the SVG output instead.
- ❌ **Don't skip tests with `.skip` "temporarily".** Fix the test, or delete it together with the behaviour it covers. Skipped tests rot.

## CI

`pnpm check` runs:

1. `tsc -b --noEmit` (types)
2. `eslint` (lint)
3. `prettier --check` (formatting)
4. `vitest run --project unit` (unit + component)
5. `vitest run --project tooling` (check script, lint rules and runner helpers)

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

| Job         | Runs                                                                                     | Needs          |
| ----------- | ---------------------------------------------------------------------------------------- | -------------- |
| `check`     | `pnpm check`                                                                             | none           |
| `e2e`       | `pnpm test:e2e` (Playwright, Chromium only); uploads `playwright-report` on failure      | none           |
| `storybook` | `pnpm build-storybook`, then `vitest run --project=storybook` (stories as browser tests) | `check`        |
| `build`     | `pnpm build` and the Pages artifact, on pushes to `main` only                            | `check`, `e2e` |
| `deploy`    | GitHub Pages deploy                                                                      | `build`        |

Playwright and the story tests stay out of `pnpm check`. They need a browser and a dev server, and `pnpm check` is the fast inner-loop gate. Run `pnpm test:e2e` locally when a change touches the canvas or a Gesture, so a red `e2e` job is not the first signal.
