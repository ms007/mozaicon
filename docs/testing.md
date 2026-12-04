# Testing

This document describes how we test the SVG Icon Creator: what to test where, patterns for SVG-specific assertions, and the golden-file approach for export.

## Testing Philosophy

- **Test at the lowest layer where the logic lives.** A pure geometry function doesn't need a Playwright test.
- **Prefer many fast tests over few slow ones.** Unit tests run in milliseconds; e2e tests run in seconds.
- **Golden files for SVG output.** Don't hand-write expected SVG strings — generate, review once, commit.
- **No snapshot-spam.** Only snapshot when the output is stable and meaningful (export, not component markup).

## The Testing Pyramid

```
         ┌─────────────┐
         │  Playwright │   ~20 tests    canvas interactions, drag, export flow
         └─────────────┘
       ┌─────────────────┐
       │  Component (RTL)│   ~50 tests  property editors, toolbar, dialogs
       └─────────────────┘
    ┌───────────────────────┐
    │   Atom / Command      │   ~80 tests  store logic, undo/redo, selection
    └───────────────────────┘
  ┌─────────────────────────────┐
  │   Pure lib/ (Vitest)        │   ~200 tests  geometry, path math, serialize
  └─────────────────────────────┘
```

Rough target ratios — not strict rules, but a sanity check.

## Layer 1: Pure Functions (`lib/`)

These are the easiest and highest-value tests. Every function in `lib/` should have tests.

### Example: Quantization

`src/lib/geometry/quantize.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { makeRect } from '@/test/fixtures/shapes'
import { quantizeRect, quantizeShape } from './quantize'

describe('quantizeRect', () => {
  it('rounds every field to 2 decimal places', () => {
    expect(quantizeRect({ x: 1.234, y: 5.678, width: 9.005, height: 2.001 })).toEqual({
      x: 1.23,
      y: 5.68,
      width: 9.01,
      height: 2,
    })
  })

  it('leaves already-clean values untouched', () => {
    const rect = { x: 1.25, y: 0, width: 10, height: 4.5 }
    expect(quantizeRect(rect)).toEqual(rect)
  })
})

describe('quantizeShape', () => {
  it('rounds position and dimensions, preserving other fields', () => {
    const shape = makeRect({ id: 'a', x: 1.111, y: 2.999, width: 3.005, height: 4.004 })
    const result = quantizeShape(shape)
    expect(result).toMatchObject({ id: 'a', x: 1.11, y: 3, width: 3.01, height: 4 })
    expect(result.corners).toBe(shape.corners)
  })
})
```

**Pattern:** Cover the happy path, edge cases (zero, negatives), and invariants (idempotence, round-trips).

### Example: Bounding Box

`src/lib/svg/bbox/bboxOf.test.ts`:

```ts
describe('bboxOf', () => {
  it('dispatches to bboxOfRect for a rect shape', () => {
    expect(bboxOf(makeRect({ x: 5, y: 10, width: 20, height: 15 }))).toEqual({
      x: 5,
      y: 10,
      width: 20,
      height: 15,
    })
  })
})
```

When a new shape type lands, add one case per type here.

## Layer 2: Atoms and Commands

Test store logic in isolation using Jotai's `createStore`.

### Pattern: Testing a Command

`src/store/commands/moveSelection.test.ts`:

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

**Rule: no raw stacks in tests.** No test reads or writes `undoStackAtom` / `redoStackAtom`. Assert history through behaviour: `canUndoAtom` / `canRedoAtom`, and the state after `undoCommand` / `redoCommand`. The stack representation is free to change (per-icon history, ADR 0002) without rewriting tests.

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

## Layer 3: Components

Use `@testing-library/react` with a Jotai `Provider` wrapping tests.

### Test Helper

`src/test/renderWithStore.tsx`:

```tsx
import { render, type RenderResult } from '@testing-library/react'
import { Provider, createStore } from 'jotai'
import type { ReactElement } from 'react'

export type TestStore = ReturnType<typeof createStore>

export interface RenderWithStoreResult extends RenderResult {
  store: TestStore
}

export function renderWithStore(
  ui: ReactElement,
  seed?: (store: TestStore) => void,
): RenderWithStoreResult {
  const store = createStore()
  seed?.(store)
  const utils = render(<Provider store={store}>{ui}</Provider>)
  return { ...utils, store }
}
```

A `renderHookWithStore` companion (same signature, wraps `renderHook`) lives next to it for hook tests.

### Example: Properties Editor

```tsx
import { screen, fireEvent } from '@testing-library/react'
import { renderWithStore } from '@/test/renderWithStore'

it('updates fill color on input', async () => {
  const { store } = renderWithStore(<PropertiesPanel />, (s) => {
    s.set(projectAtom, makeProject([makeIcon([makeRect()])]))
    s.set(selectShapesCommand, ['r1'])
  })

  const fillInput = screen.getByLabelText('Fill')
  fireEvent.change(fillInput, { target: { value: '#ff0000' } })

  expect(store.get(activeIconAtom).shapes[0].fill).toBe('#ff0000')
})
```

**Rule:** Component tests should assert **observable behavior** (store state changed, text appeared), not implementation details (which atom was called).

A dispatch across a feature seam counts as observable behavior: `ExportSection` calling `performExport(doc, target)` _is_ the component's contract. Mock the seam module and assert the call — what happens behind the seam (filenames, pipeline, downloads) is verified in that module's own tests (`performExport.test.ts`), not re-tested through the component.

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
- Transform handling
- Empty icon
- Very small numbers (precision)
- SVGO-optimized vs unoptimized output

## Layer 5: End-to-End (Playwright)

Reserve Playwright for flows that cross boundaries: real browser, real pointer events, real file downloads.

### Example: Draw-Move-Export Flow

Illustrative composite — the real specs split this per flow (`e2e/drag-to-draw.spec.ts`, `e2e/drag-to-move.spec.ts`, `e2e/export-svg.spec.ts`):

```ts
import { test, expect } from '@playwright/test'

test('draws a rect, moves it, exports valid SVG', async ({ page }) => {
  await page.goto('/')

  // Select rect tool
  await page.getByRole('button', { name: 'Rectangle' }).click()

  // Draw on canvas
  const canvas = page.locator('svg.canvas')
  await canvas.click({ position: { x: 100, y: 100 } })
  await canvas.click({ position: { x: 200, y: 200 } })

  // Move it
  const handle = canvas.locator('[data-shape-id]').first()
  await handle.dragTo(canvas, { targetPosition: { x: 300, y: 300 } })

  // Export
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export SVG' }).click(),
  ])

  const path = await download.path()
  const content = await import('node:fs').then((fs) => fs.readFileSync(path, 'utf-8'))
  expect(content).toMatch(/<rect/)
  expect(content).toMatch(/viewBox="/)
})
```

### Playwright Conventions

A few setup-specific gotchas that bite every new spec:

- **Undo is `Control+z`, never `Meta+z`.** Chromium on the Playwright runner doesn't translate `Meta` to the OS-level command modifier on macOS, so `Meta+z` is silently a no-op. Use `await page.keyboard.press('Control+z')` everywhere.
- **Always activate the tool first.** `activeToolAtom` is `string | null` and starts `null`. Tools like `rect` are one-shot — they unset themselves after one drag. A direct pointerdown on the canvas without an active tool falls through to marquee-select, not draw. Use the `activateRectTool(page)` helper in `e2e/helpers.ts` (presses `r`) before any canvas pointer interaction that's meant to draw, and re-activate it between successive draws.
- **Use the keyboard, not the toolbar button.** Tool palette buttons may move; keyboard shortcuts are stable.

### Visual Regression

Playwright can capture screenshots:

```ts
await expect(canvas).toHaveScreenshot('rect-drawn.png', {
  maxDiffPixels: 10, // tolerate anti-aliasing jitter
})
```

Store baselines in `e2e/__screenshots__/`. Regenerate with `--update-snapshots`.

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

### Round-Trip Tests

Once an SVG import/parse module lands (planned for paste/import), add the round-trip invariant: **serialize → parse → serialize should be stable.** If it fails, either serialization is lossy or parsing is lossy — both are bugs.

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

## Coverage Expectations

- **`lib/`**: 95%+ line coverage. Pure functions are cheap to test.
- **Commands**: 90%+ — every command should have at least a "happy path" and a "no-op" test.
- **Components**: 70%+ — don't chase 100%, test the logic not the markup.
- **E2E**: coverage isn't meaningful here; aim for "every critical user journey has at least one test".

## Anti-Patterns

- ❌ **Don't test Jotai itself.** `useAtomValue` works. Test what YOU wrote.
- ❌ **Don't use `waitFor` without a reason.** If you need it in a unit test, the code is probably doing something async that should be explicit.
- ❌ **Don't mock the store.** Use a real `createStore()` with seeded state — it's just as easy and far more realistic.
- ❌ **Don't snapshot React component trees.** They're noisy and break on trivial changes. Snapshot the SVG output instead.
- ❌ **Don't skip tests with `.skip` "temporarily".** Fix the test, or delete it together with the behaviour it covers. Skipped tests rot.

## CI

`pnpm check` runs:

1. `tsc --noEmit` (types)
2. `eslint` (lint)
3. `prettier --check` (formatting)
4. `vitest run --project unit` (unit + component)
5. `vitest run --project tooling` (check script and runner helpers)

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

| Job         | Runs                                                                                     | Needs          |
| ----------- | ---------------------------------------------------------------------------------------- | -------------- |
| `check`     | `pnpm check`                                                                             | none           |
| `e2e`       | `pnpm test:e2e` (Playwright, Chromium only); uploads `playwright-report` on failure      | none           |
| `storybook` | `pnpm build-storybook`, then `vitest run --project=storybook` (stories as browser tests) | `check`        |
| `build`     | `pnpm build` and the Pages artifact, on pushes to `main` only                            | `check`, `e2e` |
| `deploy`    | GitHub Pages deploy                                                                      | `build`        |

Playwright and the story tests stay out of `pnpm check`. They need a browser and a dev server, and `pnpm check` is the fast inner-loop gate. Run `pnpm test:e2e` locally when a change touches the canvas or a Gesture, so a red `e2e` job is not the first signal.
