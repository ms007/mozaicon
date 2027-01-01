---
description: Add a new shape type to the SVG Icon Creator
argument-hint: <shapeName>
allowed-tools: Read, Edit, Write, Glob, Grep, Bash(pnpm check)
---

# Add Shape: $ARGUMENTS

Add a new shape type called `$ARGUMENTS` to the SVG Icon Creator.

## Before starting

`docs/shapes.md` is the authoritative walkthrough — it stays in sync with the code. Read it first and follow it; the step list below is a summary, the doc wins if they ever disagree.

Read these files in order:

1. @docs/shapes.md — the full walkthrough (required, source of truth)
2. @src/types/shapes.ts — the current shape union
3. @src/lib/svg/shapeElement.ts — the element-tree dispatcher (`shapeToElement`); see `src/lib/svg/rectElement.ts` for the per-shape element seam pattern
4. @docs/state.md — section "State Shape" (if you need context on the schema)

## Task

Implement the new shape type following every step of the walkthrough in `docs/shapes.md` (§ Adding a New Shape Type):

1. Zod schema in `src/types/shapes.ts` (extend the discriminated union)
2. Element-tree branch in `src/lib/svg/shapeElement.ts` (`shapeToElement`); add a `src/lib/svg/<name>Element.ts` seam if rendering needs branching (as `rect` does)
3. Bounding box handler in `src/lib/svg/bbox/` (add a `.with({ type: … })` branch to `bboxOf` in `index.ts` + a per-shape file); round a bbox derived from points
4. Translate handler in `src/lib/geometry/translate.ts`
5. Fit-to-box handler in `src/lib/geometry/fitShapeToBox.ts` (used by resize and the geometry fields); a point-based shape must read `flip`
6. Quantize handler in `src/lib/geometry/quantize.ts`, plus a default name and a `materializeShape` branch in `src/store/commands/addShape.ts`
7. Layer thumbnail branches in `src/features/layers/LayerThumbnail.tsx`
8. Properties UI in `src/features/properties/` (follow the existing flat Section + Control + `preview*`/`commit*` pattern, e.g. `CornersSection.tsx`)
9. Drawing tool in `src/features/toolbar/tools/<name>.ts`, registered in `TOOL_REGISTRY` (`src/features/toolbar/registry.tsx`) with its `ToolId` added to `tools/types.ts` (only if user-drawable — ask me if unsure). For press-drag-release shapes use the `createDragTool` factory (`src/features/toolbar/tools/createDragTool.ts`); see `rect.ts` as the reference consumer. Its `draw` and `nudge` gestures reach the canvas through `gesture(state, read)` and the _Active Gesture_; no registry or store file changes. The `Tool` contract (reducer, transitions, cursor, threshold) → `docs/tools.md`; the factory config → `docs/shapes.md` § Drawing Tools.
10. Tests for: schema validation (`src/types/shapes.test.ts`), bbox correctness (`src/lib/svg/bbox/`), translate + fit-to-box (mirroring included for a point-based shape) + quantize invariants (`src/lib/geometry/`), creation defaults (`src/store/commands/addShape.test.ts`), element-tree output (`src/lib/svg/shapeElement.test.ts`), plus a fixture and a strict schema in the contract test (`src/features/canvas/shapePipeline.test.ts`)

## Rules

- **Do not suppress TypeScript errors.** After step 1, `tsc` fails at every `match(shape)` whose `.exhaustive()` lacks a branch for the new type. Those errors are your checklist. Work through them one by one, adding a `.with({ type: '<name>' }, …)` branch to each. Never add a catch-all (`P._`, `.otherwise`) to silence one, and never write a `switch` (ESLint bans it in `src/**`).
- **Do not skip tests.** Each pure-function addition (`lib/`) needs a unit test.
- **Run `pnpm check` after step 7 and again at the end.** After step 7 the type check may still report errors in `*.test.ts(x)` files and `src/test/`: the contract test's fixture and schema records stay incomplete until step 10, and existing tests that read rect fields off a `Shape` need narrowing. Stop and report if it names any other file. At the end every check must pass. Stop and report if one fails.
- **Follow existing patterns.** Look at how `rect` is implemented for reference.

## Report back

When done, summarize:

- Which files you created or modified
- How `pnpm check` finished (pass/fail)
- Any decisions you made that aren't obvious from the code (e.g., how you handled edge cases)
- Whether a drawing tool was added, or whether it still needs one
