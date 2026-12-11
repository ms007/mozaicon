# Gestures

How transient canvas interactions work: the registry, draft atoms, per-gesture mechanics, and cancellation. The commands that gestures commit are documented in [`commands.md`](./commands.md); drawing tools (Drag-to-Draw) have their own walkthrough in [`shapes.md`](./shapes.md) § Drawing Tools.

## What Is a Gesture

A **gesture** is a transient, draft-sourced interaction on the canvas with a `null → populated → null` lifecycle: the draft atom is `null` at rest, populated while the gesture is in flight, and cleared back to `null` on commit or cancel. Two kinds by input source:

- **Pointer Gestures** — driven by pointer-down-to-pointer-up, optionally promoted past a drag threshold: _Drag-to-Draw_, _Drag-to-Select_ (marquee), _Drag-to-Move_, and Resize.
- **Keyboard Gestures** — driven by key-down-to-key-up, optionally across auto-repeat: _Nudge_.

Both kinds share the same contract: one draft atom, one _Gesture Adapter_ in the _Gesture Registry_, the same `isAnyGestureActiveAtom` freeze.

**Non-gestures:** tool-mode switches (e.g. choosing the rect tool), hover affordances (cursor changes, handle highlights), and overlays that contribute additional visuals during a gesture (snap guides, smart-distance indicators). These may read gesture state but do not own a draft atom and are not entries in the registry. _Layer Reorder_ is also not a gesture — it is a standalone panel interaction that commits via ordinary commands and does not trigger the command freeze (see [`commands.md`](./commands.md) § Layer Reorder).

## Draft-then-Commit

Interactive gestures write a transient draft atom (`resizeDraftAtom`, `moveDraftAtom`, `draftShapeAtom`, …) on every sampled pointer move — these are UI state, not commands. The target model derives every draft from the active tool's state instead ([`tools.md`](./tools.md)); the Rect tool's reducer (`rectTool.draftAtom`, registered as `drawTool`) and the Select tool's marquee, move and resize fragments already do; nudge still writes its own until it migrates. A single undoable command fires on `pointerup` (or key-up for keyboard gestures). Per-frame commands are **not** the rule; they would flood the undo stack and thrash document snapshots. `ShapeRenderer` reads draft entries with fallback to the document, so the gesture renders as a draft preview without mutating the document. Numeric property fields are the exception: arrow-key steps run as a _Step Run_ that writes the document through a _Live Edit_ instead of a draft (see [ADR 0001](./adr/0001-live-edits-write-the-document.md) and [`commands.md`](./commands.md) § Live Edit).

## Gesture Registry (`src/store/atoms/gestures/registry.ts`)

The gesture registry is the single source of truth for "which gestures exist and which is active". It is an ordered list of `GestureAdapter` objects — currently Marquee → Resize → Move → Nudge → NudgeTool → Draw → DrawTool → PaintPreview — each wrapping a draft atom and an optional `displayBbox` callback. A draft atom is either written (the old hooks) or read-only and derived from tool state (Marquee, Resize, Move, NudgeTool, DrawTool); the registry holds both side by side while the migration runs. `gestureRegistry()` builds the list on first read, because a derived draft imports its tool, whose commands import `createCommand` and with it the registry. The registry is input-source-agnostic: pointer-driven adapters (Marquee, Resize, Move, Draw) are driven by pointer-down-to-pointer-up; keyboard-driven adapters (Nudge) are driven by key-down-to-key-up across auto-repeat. Both kinds share the same `GestureAdapter` contract and contribute to the same derived atoms. The core invariant is **Active Gesture iff draft atom is non-null**: a gesture is in flight exactly when its adapter's draft atom holds a value, and at most one adapter is active at any time (Marquee, Resize and Move are states of the one Select tool, the dispatcher runs one pointer gesture at a time, and the keyboard nudge handler is suppressed while a pointer gesture is active and vice versa). The at-most-one-active invariant is verified by a contract test in `registry.test.ts`. The registry holds only gestures that preview through a draft; the numeric property fields have no adapter, because their _Step Runs_ write the document through a _Live Edit_.

Three derived atoms are computed from the registry:

- **`isAnyGestureActiveAtom`** — `true` iff any adapter with `blocksCommands` has a non-null draft. The freeze follows the drafts, not whether a tool is busy: a press below the threshold is busy but not frozen ([`tools.md`](./tools.md)). Powers the command freeze in `createCommand`: while an _Active Gesture_ runs, every command dispatch — document, selection, combined — is a no-op. The freeze lives in `createCommand` itself, not only in `undoCommand` / `redoCommand`, so a stray background event (layers-panel click, `Cmd+A`, a programmatic selection write) cannot mutate state mid-drag.
- **`displayedSelectionBboxFromRegistryAtom`** — resolves what selection bbox to render by iterating adapters in precedence order. Each active adapter's `displayBbox` returns a `DisplayContribution`, a tagged union with three variants: `rect` (override with a concrete rect), `hide` (suppress the bbox entirely — returns `null`), `passThrough` (skip this adapter, continue to the next). If no adapter is active or all pass through, the atom falls back to `selectionBboxAtom`. Precedence order means Marquee's contribution always wins over Resize, Resize over Move, etc.
- **`cancelGesturesAtom`** — one write sets every _written_ adapter draft to `null`. Safe because at most one gesture is active at any time — one Cancel covers them all. Derived drafts are skipped: they clear when their tool receives `cancel` and returns to `idle`. It goes once every draft is derived.

Adding a new gesture means writing a gesture fragment of a tool ([`tools.md`](./tools.md) § Gesture Fragments) whose derived draft gets a read-only `GestureAdapter` (draft atom + optional `displayBbox`) at the correct precedence position in the registry list.

## Translation Gestures

Translation gestures translate selected shapes by a uniform `{ dx, dy }` delta and share a dedicated factory in `src/store/atoms/gestures/createTranslationGesture.ts`: `translationGestureOver(name, draftAtom)` builds the views over a draft the caller owns (Move passes its draft derived from the Select tool's state), `createTranslationGesture(name)` over a new written one (Nudge). It returns a complete `TranslationGesture` surface — the draft atom (`TranslationDraft | null`), per-shape draft lookup (`draftForShapeAtom`, an `atomFamily` of `selectAtom` slices with structural `{ dx, dy }` equality), `isActiveAtom`, and a `GestureAdapter` whose `displayBbox` translates the bbox of the draft's frozen `ids`. Move and Nudge are both thin wrappers over it (`src/store/atoms/gestures/move.ts`, `src/store/atoms/gestures/nudge.ts`).

The **Translation Draft** is the shared transient type `{ ids: string[], dx: number, dy: number } | null`. `ShapeRenderer` applies the delta as a `<g transform="translate(dx,dy)">` wrapper for each shape in `ids`, giving a draft preview without mutating the document. `ids` is the gesture's set (_Move Set_ / _Nudge Set_), captured at gesture start and intentionally frozen for the gesture's duration — the renderer and `displayBbox` key off `draft.ids`, never `selectedIdsAtom`. Selection changes from background events can't reach the gesture anyway while the command freeze is active, but the frozen set keeps that invariant explicit rather than incidental. On commit, the draft clears and the gesture dispatches one command — both current gestures commit via a single `moveSelectionCommand`.

Adding a translation gesture (e.g. paste-drag) takes three steps: call the factory, insert the adapter at the correct registry precedence position, and wire the new `draftForShapeAtom` into `ShapeRenderer` — the renderer subscribes to each translation gesture's per-shape lookup explicitly and sums the offsets; nothing self-wires. For non-translational gestures that produce per-shape geometry or a selection rather than a uniform delta (Resize, Draw, Marquee), write a bespoke adapter directly.

## Gesture Sampler (`src/lib/svg/gestureSampler.ts`)

A per-gesture plain object created by `createGestureSampler(svg, scheduler)`. It caches the inverse screen-to-viewBox CTM once at construction (a single forced layout read via `svg.getScreenCTM()`) and exposes three methods:

- `toViewBox(screenPoint)` — synchronous, DOM-free coordinate conversion.
- `schedule(screenPoint, modifiers, callback)` — coalesces pointer samples to at most one delivery per animation frame, carrying the latest modifier state (shift/alt).
- `stop()` — cancels any pending frame delivery.

The scheduler is injectable (`FrameScheduler` interface — `request` / `cancel`) so unit tests can drive delivery synchronously without timers. A _Gesture Adapter_ creates a Gesture Sampler at gesture start and calls `stop()` on `pointerup` or cancel; between those events, every `pointermove` calls `schedule()` instead of writing the draft atom directly, ensuring draft writes are frame-throttled (≤1 per frame). The cached CTM is valid for the gesture's duration under current-viewBox semantics (no zoom/pan mid-gesture); when zoom/pan support lands, the single invalidation seam is the constructor — create a new sampler with a fresh CTM.

## Per-Gesture Mechanics

Pointer gestures share the **3-screen-pixel drag threshold** (`DRAG_THRESHOLD_PX`): pointerdown installs a pending interaction, crossing the threshold promotes it into the gesture, a sub-threshold pointerup is the _Click-Fallback_ instead. Resize waits for about 5 screen px (`RESIZE_THRESHOLD_PX`, O6). The tool states its threshold per state (`dragThreshold(state)`) and the dispatcher applies it ([`tools.md`](./tools.md)).

### Drag-to-Move

The click-and-move fragment of the Select tool ([`tools.md`](./tools.md) § Click and move). A press on a shape is a press below the threshold; crossing it at `drag-start` promotes it into a Drag-to-Move. At `drag-start` the _Move Set_ is captured: the selection (or the pending selection, below) filtered to _Selectable Shapes_ (`visible && !locked`). A pressed shape that is no longer selectable, or an empty Move Set, keeps the press a press (S-15). Locked shapes are never hit — a press on one hits what lies below it. Shift on the latest pointer frame axis-locks the delta to the dominant axis since the origin. On the `up` a single `moveSelectionCommand` commits the final `{ ids, dx, dy }` at the release point — one _History Entry_, none for a zero delta. A cancel drops the draft, leaving the document at its pre-gesture value.

**Select-and-move.** Pressing a shape that is _not_ part of the current selection and dragging it is one undo step (ADR 0002). Nothing is dispatched at the press or at `drag-start`; instead `drag-start` reads the _pending selection_ — `[id]`, or with Shift held at the `down` the current selection with `id` toggled in — and the Move Set is taken from it. The pending selection rides on the derived draft (`moveDraftAtom.selection`), and `selectedIdsAtom` reads it while the draft is non-null, so the pressed shape shows as selected and moves with the Move Set during the drag. On the `up` one combined `selectAndMoveCommand` moves the shapes and sets the selection; its `selectionBefore` is the selection from before the press, because the real selection never changed during the gesture. A release back at the start point commits only the selection step.

**Cancel.** The press decides the selection, the gesture decides the geometry. Any cancel — Escape, `pointercancel`, blur, a hidden tab, a tool switch — of a press on a shape or of a move commits the pending selection, if any, as one `selectShapesCommand` and nothing else (S-19, S-20). Below the threshold it is read at the cancel. The fragment owns this rule; the Escape ladder knows nothing about it.

### Drag-to-Select (Marquee)

A fragment of the Select tool: a press on empty canvas, dragged past the threshold. States, edges and cancel rule are in [`tools.md`](./tools.md) § Marquee. `marqueeDraftAtom` is derived from the tool's `marquee` state and holds `{ pointerId, startScreen, startViewBox, current, additive, baseSelection }`; it is `null` below the threshold. Hit-test is _Bbox_ intersection against the marquee rect, restricted to _Selectable Shapes_ (`marqueeSelection`). Without Shift the gesture replaces the selection on the `up`; with Shift held at the `down` it commits the symmetric difference against the _Base Selection_, read at `drag-start` — the modifier is captured once and stays fixed for the gesture's duration. A derived `previewSelectedIdsAtom` reads the draft to compute the hypothetical selection live; the resize handles are inert while the draft is non-null, and `MarqueeOverlay` renders the rect. The marquee adapter does not freeze commands (`blocksCommands: false`). `selectedIdsAtom` stays untouched for the gesture's duration; on the `up` a single `selectShapesCommand` commits the final set — one _History Entry_. Any cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch) returns the tool to `idle`, which clears the draft and leaves the selection at its pre-gesture value.

### Drag-to-Draw

Creating a new shape by press-drag-release; start and end point determine the geometry. The draw fragment (states, edges, derived draft, cancel rule) is in [`tools.md`](./tools.md) § Draw; the tool config (`geometryFromDrag`, modifiers) in [`shapes.md`](./shapes.md) § Drawing Tools.

### Nudge

The keyboard translation gesture. A key-down on an arrow key with a non-empty selection begins the gesture; subsequent arrow presses (including auto-repeat) accumulate into the running delta. The _Nudge Set_ is captured the same way as the _Move Set_: the current selection filtered to _Selectable Shapes_. On key-up (when all arrow keys are released) a single `moveSelectionCommand` commits the accumulated `{ ids, dx, dy }` — one _History Entry_ collapsing the entire arrow-key run. Escape clears the draft without committing. Suppressed when an editable element (input, textarea, contenteditable) has focus.

The tools already carry the target: a nudge fragment in Select and every drag tool, with a derived draft (`nudgeToolDraftAtom`), see [`tools.md`](./tools.md) § Nudge. Until the keyboard router sends them key events, `useNudgeKeyboard` drives the nudge in the app. Nudge needs key-up to end the gesture, which the one-shot shortcut registry can't express. So `useNudgeKeyboard.ts` owns its own `window` listeners for `keydown` and `keyup`. ESLint rejects such listeners everywhere except the files allowlisted in `eslint.config.js`. A new held-key Gesture adds its hook there.

### Resize

A fragment of the Select tool: a press on a handle, dragged past about 5 screen px. States, edges and cancel rule are in [`tools.md`](./tools.md) § Resize. Eight **Resize Handles** render around the selection bbox: 4 at corners, 4 at edge midpoints, each with a transparent hit-area sibling at double the visual radius; visual radius is `4 / viewBoxScale` so handles stay the same screen size at every zoom level (rendered by `ResizeHandles` inside `SelectionOverlay`). The **Resize Anchor** — the point diametrically opposite the dragged handle — stays fixed while the dragged handle and adjacent edges follow the pointer: opposite corner for corner handles, opposite edge midpoint for edge handles. The **Resize Draft** is transient per-shape geometry (`Record<id, Rect> | null`) in `resizeDraftAtom`, derived from the tool's `resizing` state through `computeResizeDraft` (`resizeGeometry.ts`); `ShapeRenderer` reads draft entries with fallback to the document. The handle hit area carries `data-hit="handle"` for the dispatcher's hit-test and no pointer handler (I1). On the `up` the tool returns to `idle`, which clears the draft, and a single undoable `resizeShapeCommand` commits the final geometry at the release point. A release below the threshold commits nothing. Any cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch), below or past the threshold, leaves the document and the selection as they were, and the rest of the pointer is ignored (S-34, S-36). While pressed and resizing the Artboard shows the handle's resize cursor from `cursor(state)` (S-37).

### Click-Fallback

What a sub-threshold pointer down/up does instead of the gesture. A press on a shape below the threshold is the click of the click-and-move fragment, see [`tools.md`](./tools.md) § Click and move.

| Pending gesture | Sub-threshold pointerup                                              |
| --------------- | -------------------------------------------------------------------- |
| Drag-to-Draw    | Inserts a default-size shape with the click point as top-left corner |
| Drag-to-Select  | `clearSelectionCommand` without Shift; no-op with Shift              |
| Resize          | Nothing                                                              |

## Cancellation & Escape Priority

`Escape` is a priority ladder owned by the Canvas Input Dispatcher (`runEscapeLadder`, `src/features/canvas/input/escapeLadder.ts`). The `canvas.escape` binding in `bindings.ts` keeps only its hint and calls the ladder. **Early return after the first matching rung**:

1. Rung 1: busy tool → `cancel('escape')` to the active tool (`cancelActiveTool`, [`tools.md`](./tools.md) § Escape Ladder), return. Today the Rect tool and every pointer gesture of the Select tool (marquee, click and move, resize), from their press below the threshold on; the tool stays active. A cancelled press or move on a shape commits its pending selection (§ Drag-to-Move).
2. Interim rung: active gesture of an old hook → `cancelGesturesAtom`, return (until the keyboard router drives nudge and every draft is derived). The pending change is not a _History Entry_ yet, so there is nothing to undo — only transient drafts to clear (nudge).
3. Rung 2: a tool other than Select is active → `switchTool(store, 'select')`, return.
4. Rung 3: non-empty selection → `clearSelectionCommand`, return.

Escape is one of several cancel sources. A busy tool also gets `cancel` from `pointercancel`, `lostpointercapture` during a press, `window` `blur`, a hidden tab and `switchTool` — see [`tools.md`](./tools.md) § Canvas Input Dispatcher. Blur and a hidden tab cancel a draw, a marquee, a move or a resize instead of letting the `up` commit blind (G-08, S-07, S-20, S-34).

The ladder is "one step up" — Escape never reaches past the first rung that applies. Combining rungs in a single press (cancel _and_ clear selection together) is a regression: cancel means "return to the state before the gesture started", not "throw away gesture and selection in one stroke".

### Overlay Escape interception

Overlay primitives resolve Escape locally and must stop it before it reaches the `window`-level ladder. The _Color Picker_ popover is the first such case. While open it keeps the _Paint Preview Draft_ populated, so the interim rung (active gesture) would otherwise fire on every Escape and revert without closing; instead the popover intercepts Escape (Radix `onEscapeKeyDown`) and calls `stopPropagation()`, resolving it in two local steps:

1. Hex field with an uncommitted buffer → discard the buffer (NumberInput semantics), keep the popover open.
2. Otherwise → close the popover and discard the preview draft (revert to the color before opening), without committing.

Because the event never reaches `window`, the central ladder's tool-deactivate and clear-selection rungs stay untouched — closing a picker never doubles as deactivating the active tool.

## Paint-Merging Drafts

All drafts described above merge **geometry** — they override a shape's position or size while the gesture is in flight. A paint-merging draft instead overrides **paint attributes** (fill color and/or stroke color), leaving geometry untouched. The renderer merges paint entries from the draft over the shape's stored attributes in `ShapeRenderer`.

### Paint Preview Draft

The channel-neutral paint-merging draft: `paintPreviewDraftAtom` in `src/store/atoms/gestures/paintPreview.ts`. It holds `Record<string, PaintOverride> | null`, where `PaintOverride` is `{ fill?: string; stroke?: string }`. Per-shape lookup is `paintPreviewDraftForShapeAtom` (an `atomFamily` of `selectAtom` slices with structural equality).

**`blocksCommands: false`.** Unlike geometry drafts, the paint preview adapter does _not_ freeze commands. This is deliberate: deliberately closing the _Color Picker_ must (1) clear the draft, then (2) dispatch the corresponding set-color command — both in the same synchronous turn. If the adapter blocked commands, step 2 would no-op. The close handler clears the draft first so `isAnyGestureActiveAtom` flips back to `false` before the command dispatches. This ordering produces exactly one undo step per picker session.

Two consumers write this draft:

- **Stroke Color Picker** (`previewStrokeColor`): the picker keeps the draft populated for its whole open session — pad, hue, and hex edits write only the draft (stroke color override per selected shape). A deliberate close (outside-click, confirm) clears the draft + commits one `setStrokeColorCommand`; Escape clears without committing (revert).
- **Fill Color Picker** (`previewFillColor`): same lifecycle as the stroke picker but writes fill overrides. Deliberate close commits one `setFillColorCommand`; Escape reverts.
