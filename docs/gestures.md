# Gestures

How transient canvas interactions work: the registry, the Active Gesture, per-gesture mechanics, and cancellation. The commands that gestures commit are documented in [`commands.md`](./commands.md); drawing tools (Drag-to-Draw) have their own walkthrough in [`shapes.md`](./shapes.md) § Drawing Tools.

## What Is a Gesture

A **gesture** is a transient, draft-sourced interaction on the canvas with a `null → populated → null` lifecycle: the tool's gesture is `null` at rest, populated while the gesture is in flight, and cleared back to `null` on commit or cancel. Two kinds by input source:

- **Pointer Gestures** — driven by pointer-down-to-pointer-up, optionally promoted past a drag threshold: _Drag-to-Draw_, _Drag-to-Select_ (marquee), _Drag-to-Move_, and Resize.
- **Keyboard Gestures** — driven by key-down-to-key-up, optionally across auto-repeat: _Nudge_.

Both kinds share the same contract: one case of the _Active Gesture_, decided per kind by the _Gesture Registry_, and the same `isFrozenAtom` freeze.

**Non-gestures:** tool-mode switches (e.g. choosing the rect tool), hover affordances (cursor changes, handle highlights, the Hover Highlight — see [`tools.md`](./tools.md) § Canvas Hover), and overlays that contribute additional visuals during a gesture (snap guides, smart-distance indicators). These may read gesture state but are no case of the _Active Gesture_. _Layer Reorder_ is also not a gesture — it is a standalone panel interaction that commits via ordinary commands and does not trigger the command freeze (see [`commands.md`](./commands.md) § Layer Reorder).

## Draft-then-Commit

Every tool gesture is a case of the _Active Gesture_ (`move`, `nudge`, `resize`, `draw`, `marquee`), derived from the active tool's state through `tool.gesture(state, read)` ([`tools.md`](./tools.md)) — UI state, not commands, and never written. Paint Preview is the only written draft. A single undoable command fires on `pointerup` (or key-up for keyboard gestures). Per-frame commands are **not** the rule; they would flood the undo stack and thrash document snapshots. `ShapeRenderer` reads `renderedShapeAtom(id)`, the stored shape with the gesture applied, so the gesture renders as a preview without mutating the document. Numeric property fields are the exception: arrow-key steps run as a _Step Run_ that writes the document through a _Live Edit_ instead of a draft (see [ADR 0001](./adr/0001-live-edits-write-the-document.md) and [`commands.md`](./commands.md) § Live Edit).

## Gesture Registry (`src/store/atoms/gestures/registry.ts`)

The registry is the one place that decides what each gesture shows on the canvas and whether it freezes. It has two inputs and no list:

- **`activeGestureAtom`** — the _Active Gesture_ (`src/store/atoms/gestures/activeGesture.ts`): a discriminated union on `kind`, `move` and `nudge` (both a _Translation Draft_), `resize` (_Geometry Overrides_, `Record<id, Shape>`), `draw` (the draft `Shape`), `marquee` (the rect, the preview selection ids and `additive`), or `null`. It reads the active tool's view: the store may not import features ([ADR 0003](./adr/0003-store-does-not-depend-on-features.md)), so `src/features/canvas/input/toolView.ts` computes `{ gesture, hover }` from the active tool and its state, and the app (`main.tsx`), the Vitest setup and the Storybook preview call `registerToolView` once. A read before registration throws. Only the active tool has a gesture, and a tool runs one gesture at a time (arrow keys do nothing during a pointer gesture, a press does nothing during a nudge, K-11, K-12; `switchTool` cancels a busy tool first), so there is never a second gesture to rank.
- **`paintPreviewDraftAtom`** — the _Paint Preview Draft_, written by the properties panel (see below).

Every view except `canStartNudgeAtom` matches on `kind` with `.exhaustive()`, so a new kind fails type-checking until the registry handles it. `canStartNudgeAtom` only checks that no gesture is active, so a new kind blocks a nudge by default. There is no cancel atom: a gesture clears when its tool receives `cancel` and returns to `idle`. Tests put the active tool into a gesture through the fixtures in `src/test/fixtures/` (`seedDraw`, `seedMove`, …), which activate the tool with `switchTool` first.

- **`isFrozenAtom`** — the glossary's _Frozen_: true for `move`, `nudge`, `resize` and `draw`; false for `marquee`, no gesture and the Paint Preview. The freeze follows the gesture, not whether a tool is busy: a press below the threshold is busy but not frozen ([`tools.md`](./tools.md)). Powers the command freeze in `createCommand`: every command dispatch — document, selection, combined — is a no-op while it is true, and so are undo, redo and a new _Live Edit_. The freeze lives in `createCommand` itself, so a stray background event (layers-panel click, `Cmd+A`, a programmatic selection write) cannot mutate state mid-drag.
- **`displayedSelectionBboxAtom`** — the selection bbox `SelectionOverlay` and `ResizeHandles` draw. `move` and `nudge` translate the bbox of the frozen ids (visible shapes only; none hides it); `resize` shows the union of the bboxes of its _Geometry Overrides_; `draw` the draft shape's bbox; `marquee` the preview selection's bbox, hides it for an additive marquee without a preview, else falls through. Without a gesture (the Paint Preview included), the visible selection bbox. Internally each kind yields a `DisplayContribution` (`rect`, `hide`, `passThrough`).
- **`renderedShapeAtom(id)`** — `{ shape, offset }`: the stored shape, or its _Geometry Override_ in its place, with the paint override merged on top, plus the `{ dx, dy }` of a move or nudge whose ids include it. Each input is a per-shape selector with its own equality, so a shape no gesture touches keeps its value by reference and does not re-render. It is `undefined` once the stored shape is gone, override or not. `ShapeRenderer` reads only this atom.
- **`canStartNudgeAtom`** — no _Active Gesture_ and no Paint Preview. The nudge fragment's only start guard.

The marquee overlays read their own selectors over the `marquee` case (`src/features/canvas/marqueeViews.ts`), and `selectedIdsAtom` reads the pending selection from the `move` case. The registry holds only gestures that preview through a draft; the numeric property fields are not in it, because their _Step Runs_ write the document through a _Live Edit_.

Adding a gesture means writing a gesture fragment of a tool ([`tools.md`](./tools.md) § Gesture Fragments) whose `xGestureOf(state, read)` returns one of the existing kinds. A gesture that edits shapes other than by a uniform offset carries finished shapes as Geometry Overrides in the `resize` case and commits them through its own command over `replaceShapes` ([ADR 0004](./adr/0004-gestures-replace-whole-shapes.md)). A new kind is added to `ActiveGesture`, and the type checker then lists every registry view that must decide it.

## Translation Gestures

_Drag-to-Move_ and _Nudge_ translate shapes by a uniform `{ dx, dy }`: their cases (`move`, `nudge`) carry a **Translation Draft** `{ ids, dx, dy, selection? }`. They are separate kinds because `ResizeHandles` goes inert during a move but not during a nudge. `ShapeRenderer` applies the offset from `renderedShapeAtom` as a `<g transform="translate(dx,dy)">` wrapper, giving a preview without mutating the document. `ids` is the gesture's set (_Move Set_ / _Nudge Set_), captured at gesture start and frozen for the gesture's duration — the renderer and the displayed bbox key off `draft.ids`, never `selectedIdsAtom`. On commit the gesture clears and dispatches one command — both commit via a single `moveSelectionCommand` (a select-and-move via `selectAndMoveCommand`).

A new translating gesture returns `{ kind: 'move' | 'nudge', draft }` from its fragment and touches no registry or renderer file.

## Gesture Sampler (`src/lib/svg/gestureSampler.ts`)

A per-gesture plain object created by `createGestureSampler(svg, scheduler)`. It caches the inverse screen-to-viewBox CTM once at construction (a single forced layout read via `svg.getScreenCTM()`) and exposes three methods:

- `toViewBox(screenPoint)` — synchronous, DOM-free coordinate conversion.
- `schedule(screenPoint, modifiers, callback)` — coalesces pointer samples to at most one delivery per animation frame, carrying the latest modifier state (shift/alt).
- `stop()` — cancels any pending frame delivery.

The scheduler is injectable (`FrameScheduler` interface — `request` / `cancel`) so unit tests can drive delivery synchronously without timers. The Canvas Input Dispatcher owns every sampler ([`tools.md`](./tools.md) § Canvas Input Dispatcher): it creates one per press at the `down` and stops it on the `up` or a cancel, and one for `hover` while no pointer is pressed. Every `pointermove` calls `schedule()`, so a tool gets at most one `drag-start`/`drag` or `hover` per frame, and its derived drafts update at most once per frame. The cached CTM is valid for the gesture's duration under current-viewBox semantics (no zoom/pan mid-gesture); when zoom/pan support lands, the single invalidation seam is the constructor — create a new sampler with a fresh CTM.

## Per-Gesture Mechanics

Pointer gestures share the **3-screen-pixel drag threshold** (`DRAG_THRESHOLD_PX`): pointerdown installs a pending interaction, crossing the threshold promotes it into the gesture, a sub-threshold pointerup is the _Click-Fallback_ instead. Resize waits for about 5 screen px (`RESIZE_THRESHOLD_PX`, O6). The tool states its threshold per state (`dragThreshold(state)`) and the dispatcher applies it ([`tools.md`](./tools.md)).

### Drag-to-Move

The click-and-move fragment of the Select tool ([`tools.md`](./tools.md) § Click and move). A press on a shape is a press below the threshold; crossing it at `drag-start` promotes it into a Drag-to-Move. At `drag-start` the _Move Set_ is captured: the selection (or the pending selection, below) filtered to _Selectable Shapes_ (`visible && !locked`). A pressed shape that is no longer selectable, or an empty Move Set, keeps the press a press (S-15). Locked shapes are never hit — a press on one hits what lies below it. Shift on the latest pointer frame axis-locks the delta to the dominant axis since the origin. On the `up` a single `moveSelectionCommand` commits the final `{ ids, dx, dy }` at the release point — one _History Entry_, none for a zero delta. A cancel drops the draft, leaving the document at its pre-gesture value. With _Snap to Pixel Grid_ on, read once at `drag-start`, the top-left corner of the Move Set's Bbox lands on an integer position in the draft and the commit alike; Shift's locked axis is chosen before rounding and keeps a delta of exactly 0 ([`tools.md`](./tools.md) § Click and move). Holding `G` inverts snapping while the key is down, and the draft follows at once ([`tools.md`](./tools.md) § Hold G). Nudges stay exact.

**Select-and-move.** Pressing a shape that is _not_ part of the current selection and dragging it is one undo step (ADR 0002). Nothing is dispatched at the press or at `drag-start`; instead `drag-start` reads the _pending selection_ — `[id]`, or with Shift held at the `down` the current selection with `id` toggled in — and the Move Set is taken from it. The pending selection rides on the `move` case (`draft.selection`), and `selectedIdsAtom` reads it while the draft is non-null, so the pressed shape shows as selected and moves with the Move Set during the drag. On the `up` one combined `selectAndMoveCommand` moves the shapes and sets the selection; its `selectionBefore` is the selection from before the press, because the real selection never changed during the gesture. A release back at the start point commits only the selection step.

**Cancel.** The press decides the selection, the gesture decides the geometry. Any cancel — Escape, `pointercancel`, blur, a hidden tab, a tool switch — of a press on a shape or of a move commits the pending selection, if any, as one `selectShapesCommand` and nothing else (S-19, S-20). Below the threshold it is read at the cancel. The fragment owns this rule; the Escape ladder knows nothing about it.

### Drag-to-Select (Marquee)

A fragment of the Select tool: a press on empty canvas, dragged past the threshold. States, edges and cancel rule are in [`tools.md`](./tools.md) § Marquee. The `marquee` case is derived from the tool's `marquee` state and holds the rect, the preview ids and `additive`; there is none below the threshold. Hit-test is _Bbox_ intersection against the marquee rect, restricted to _Selectable Shapes_ (`marqueeSelection`). Without Shift the gesture replaces the selection on the `up`; with Shift held at the `down` it commits the symmetric difference against the _Base Selection_, read at `drag-start` — the modifier is captured once and stays fixed for the gesture's duration. The fragment computes the hypothetical selection (`previewIds`) with `marqueeSelection`, because the store may not import it; the resize handles are inert during the marquee, `MarqueeOverlay` renders the rect and `MarqueeHighlightOverlay` the preview ids. The marquee does not freeze commands. `selectedIdsAtom` stays untouched for the gesture's duration; on the `up` a single `selectShapesCommand` commits the final set — one _History Entry_. Any cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch) returns the tool to `idle`, which clears the draft and leaves the selection at its pre-gesture value.

### Drag-to-Draw

Creating a new shape by press-drag-release; start and end point determine the geometry. The draw fragment (states, edges, derived draft, cancel rule) is in [`tools.md`](./tools.md) § Draw; the tool config (`geometryFromDrag`, modifiers) in [`shapes.md`](./shapes.md) § Drawing Tools. With _Snap to Pixel Grid_ on, the start and end points snap to integer positions in the draft and the commit alike; the setting is read once at `drag-start` (a click: at the `up`), so changing it mid-drag doesn't affect the running drag. Holding `G` inverts it for the end point while the key is down; the start point keeps the setting's rounding ([`tools.md`](./tools.md) § Hold G). Escape cancels a snapped draw like any other.

### Nudge

The keyboard translation gesture. A key-down on an arrow key with a non-empty selection begins the gesture; subsequent arrow presses (including auto-repeat) accumulate into the running delta. The _Nudge Set_ is captured the same way as the _Move Set_: the current selection filtered to _Selectable Shapes_. On key-up (when all arrow keys are released) a single `moveSelectionCommand` commits the accumulated `{ ids, dx, dy }` — one _History Entry_ collapsing the entire arrow-key run. Escape clears the draft without committing. Suppressed when an editable element (input, textarea, contenteditable) has focus.

Nudge is a fragment of Select and of every drag tool, whose case is `nudge`, see [`tools.md`](./tools.md) § Nudge. The tool stays active. The Keyboard Router feeds it: the fragment captures arrow keys through `capturesKey`, so the router sends it `key-down` (auto-repeat included) and, while it is busy, `key-up` ([`tools.md`](./tools.md) § Keyboard Router). One gesture at a time: arrow keys during a pointer gesture, below the threshold included, do nothing, and a press during a nudge does nothing (K-11, K-12). Escape, a window blur, a hidden tab and a tool switch cancel it without a commit (K-08, K-13). A new held-key gesture is a fragment that captures its keys — it adds no listener.

### Resize

A fragment of the Select tool: a press on a handle, dragged past about 5 screen px. States, edges and cancel rule are in [`tools.md`](./tools.md) § Resize. Eight **Resize Handles** render around the selection bbox: 4 at corners, 4 at edge midpoints, each with a transparent hit-area sibling at double the visual radius; visual radius is `4 / viewBoxScale` so handles stay the same screen size at every zoom level (rendered by `ResizeHandles` inside `SelectionOverlay`). The **Resize Anchor** — the point diametrically opposite the dragged handle — stays fixed while the dragged handle and adjacent edges follow the pointer: opposite corner for corner handles, opposite edge midpoint for edge handles. The **Resize Draft** is the finished shapes (`Record<id, Shape>`, **Geometry Overrides**) in the `resize` case, derived from the tool's `resizing` state through `computeResizeDraft` (`resizeGeometry.ts`), which scales each shape's bbox and fits the shape into it with `fitShapeToBox`; `renderedShapeAtom` renders each override in place of the stored shape. The handle hit area carries `data-hit="handle"` for the dispatcher's hit-test and no pointer handler (I1). On the `up` the tool returns to `idle`, which clears the draft, and a single undoable `resizeShapeCommand` commits the overrides at the release point. A release below the threshold commits nothing. Any cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch), below or past the threshold, leaves the document and the selection as they were, and the rest of the pointer is ignored (S-34, S-36). While pressed and resizing the Artboard shows the handle's resize cursor from `cursor(state)` (S-37). With _Snap to Pixel Grid_ on, read once at `drag-start`, the dragged edge or corner lands on an integer position in the draft and the commit alike, the fixed edge stays put, and a snapped resize keeps the frame at least 1 in size on the axes the handle changes (`MIN_SNAPPED_SIZE`; shapes inside a multi-selection may become smaller); with it off there is no minimum ([`tools.md`](./tools.md) § Resize). Holding `G` inverts snapping while the key is down ([`tools.md`](./tools.md) § Hold G).

### Click-Fallback

What a sub-threshold pointer down/up does instead of the gesture. A press on a shape below the threshold is the click of the click-and-move fragment, see [`tools.md`](./tools.md) § Click and move.

| Pending gesture | Sub-threshold pointerup                                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Drag-to-Draw    | Inserts a default-size shape with the click point as top-left corner (the nearest grid point with _Snap to Pixel Grid_ on) |
| Drag-to-Select  | `clearSelectionCommand` without Shift; no-op with Shift                                                                    |
| Resize          | Nothing                                                                                                                    |

## Cancellation & Escape Priority

`Escape` is a priority ladder owned by the Canvas Input Dispatcher (`runEscapeLadder`, `src/features/canvas/input/escapeLadder.ts`). The `canvas.escape` binding in `bindings.ts` keeps only its hint and calls the ladder. **Early return after the first matching rung**:

1. Rung 1: busy tool → `cancel('escape')` to the active tool (`cancelActiveTool`, [`tools.md`](./tools.md) § Escape Ladder), return. Every gesture of every tool — draw, marquee, click and move, resize, nudge — from its press below the threshold or its first arrow key on; the tool stays active. One Escape during a nudge cancels the nudge and nothing else. A cancelled press or move on a shape commits its pending selection (§ Drag-to-Move).
2. Rung 2: a tool other than Select is active → `switchTool(store, 'select')`, return.
3. Rung 3: non-empty selection → `clearSelectionCommand`, return.

Escape is one of several cancel sources. A busy tool also gets `cancel` from `pointercancel`, `lostpointercapture` during a press, `window` `blur`, a hidden tab and `switchTool` — see [`tools.md`](./tools.md) § Canvas Input Dispatcher. Blur and a hidden tab cancel a draw, a marquee, a move or a resize instead of letting the `up` commit blind, and a nudge without a commit (G-08, S-07, S-20, S-34, K-08).

The ladder is "one step up" — Escape never reaches past the first rung that applies. Combining rungs in a single press (cancel _and_ clear selection together) is a regression: cancel means "return to the state before the gesture started", not "throw away gesture and selection in one stroke".

### Overlay Escape interception

An open overlay that handles Escape must keep the ladder from running.

**How it works.** Most overlays listen for Escape on `window`, as the Keyboard Router does, so they can't stop the event before it reaches the router. Each open overlay is a layer in the stack of `src/components/primitives/overlay/layers.ts`. The router asks `anyLayerOwnsEscape(event)` and does nothing if a layer answers this Escape. It doesn't check `event.defaultPrevented`, because its listener usually runs before the overlay's. Only the innermost layer that handles Escape closes, so two open overlays take two presses, and the next press runs the ladder. A layer opened with `escape: false` doesn't count. An overlay that uses `useDismiss` or `useFocusTrap` is registered without extra code.

**Other keys.** The router also asks `anyLayerTrapsKeys()` and ignores every key while a focus trap is open, which today means the alert dialog. A popover has no trap, so a shortcut still runs while the focus is in the Color Picker: `.` shrinks the islands, which closes the picker.

**The tooltip.** A layer opened with `passEscape: true` closes on Escape, even if a focused field stops the event, but doesn't keep the ladder from running, unless another beui overlay is open below it. The tooltip is the only `passEscape` layer: it opens by itself, so closing it must not cost the user the Escape that cancels a gesture or clears the selection. So a tooltip over the open Color Picker takes the first press and the picker the next one.

**The Color Picker.** Its popover is a beui overlay. Escape takes two steps:

1. A hex or RGB field with uncommitted text discards the text and stops the event. The popover stays open.
2. Otherwise the popover closes and discards the preview draft, without committing. The color is the one from before opening, and the focus returns to the swatch.

The hex field next to the swatch does the same while the picker is open. The ladder doesn't run in either step, so the tool and the selection stay.

**The alert dialog.** It uses `useFocusTrap`, which listens on `document`. Escape closes it and the focus returns to the button that opened it. While it is open the Keyboard Router ignores every other key, wherever the focus is, so no shortcut and no tool sees it.

## Paint-Merging Drafts

All drafts described above merge **geometry** — they override a shape's position or size while the gesture is in flight. A paint-merging draft instead overrides **paint attributes** (fill color and/or stroke color), leaving geometry untouched. `renderedShapeAtom` merges the paint entries over the shape's stored attributes.

### Paint Preview Draft

The channel-neutral paint-merging draft: `paintPreviewDraftAtom` in `src/store/atoms/gestures/paintPreview.ts`. It holds `Record<string, PaintOverride> | null`, where `PaintOverride` is `{ fill?: string; stroke?: string }`. Per-shape lookup is `paintPreviewDraftForShapeAtom` (an `atomFamily` of `selectAtom` slices with structural equality).

**Not frozen.** Unlike geometry drafts, the Paint Preview does _not_ freeze commands. This is deliberate: deliberately closing the _Color Picker_ must (1) clear the draft, then (2) dispatch the corresponding set-color command — both in the same synchronous turn. If it froze commands, step 2 would no-op. The close handler clears the draft first, so the command lands outside the preview. This ordering produces exactly one undo step per picker session.

Two consumers write this draft:

- **Stroke Color Picker** (`previewStrokeColor`): the picker keeps the draft populated for its whole open session — pad, hue, and hex edits write only the draft (stroke color override per selected shape). A deliberate close (a press outside, focus that moves outside, the swatch or the close button) clears the draft + commits one `setStrokeColorCommand`; Escape clears without committing (revert).
- **Fill Color Picker** (`previewFillColor`): same lifecycle as the stroke picker but writes fill overrides. Deliberate close commits one `setFillColorCommand`; Escape reverts.
