# Glossary

Shared vocabulary for the Mozaicon project, grouped by topic. Entries are **definition + boundary only** — mechanics live in the thematic docs and the code. Data-model terms are also defined as Zod schemas in `src/types/`.

## Project

**Project** — The top-level container holding many _Icons_: `{ id, icons, activeIconId, nextIconNumber }`, one in-memory project per session in `projectAtom` (the single Immer root). `nextIconNumber` is a monotonic default-name counter — never reused after a delete. See [`state.md`](./state.md).

**Icon** — One designable unit `{ id, name, viewBox, shapes }`; each icon keeps its own viewBox, and the `name` drives the export filename. Deleting an icon is final and asks for confirmation first; the last icon cannot be deleted. Formerly _Document_ (term retired).

**Active Icon** — The icon currently projected onto the canvas (`project.activeIconId`), read and written through the `activeIconAtom` lens. Each icon behaves like a file with its own undo/redo history; undo and redo only touch the active icon. Switching it is navigation, not a _History Entry_, and leaves every icon's history untouched. See [ADR 0002](./adr/0002-undo-history-per-icon.md).

**Document** — Retired term; where it still appears, read it as "the active icon".

## Canvas

**Canvas** — The `<svg>` element rendered by `CanvasStage`, 1:1 with the icon coordinate system. Boundary: the _Artboard_ frames it; the _Icon_ is the data it projects. See [`canvas-chrome.md`](./canvas-chrome.md).

**Artboard** — The gesture-origin surface: a `<div>` wrapper that frames the Canvas. A press on the Artboard itself, the padding ring included, or on the Canvas begins a gesture; a press on chrome inside the Artboard never does. It owns no tool lifecycle or pointer bridge: the _Canvas Input Dispatcher_ listens on it. Boundary: _Canvas_ (the `<svg>` it wraps) and _Page_ (the surrounding app chrome). See [`canvas-chrome.md`](./canvas-chrome.md).

**Pixel Grid** — The thin solid lines at every integer position, both edges included, rendered as the deepest layer inside the 528px Canvas, so one unit of a 24×24 icon is 22 screen pixels. The lines are 1 screen pixel wide and shifted half a screen pixel right and down so each fills exactly one pixel; the shift is display only. It ignores pointer events; it only shows the positions, which _Snap to Pixel Grid_ places shapes on — not part of the document model, never exported. Hidden while the _Design Grid_ is shown. See [`canvas-chrome.md`](./canvas-chrome.md).

**Design Grid** — The optional Lucide-style template for a 24×24 icon: grid lines, _Padding_, _Path Boundary_, axes, _Keylines_ and _Spacing Gauge_, shown above the shapes and below the selection overlay in place of the _Pixel Grid_. Off on load; a session-local setting toggled from the _Canvas Settings Bar_ or with `Shift+K`, and not a _History Entry_. Only shown for a viewBox of `0 0 24 24`; any other viewBox keeps the _Pixel Grid_. Display only: not part of the _Icon_, never exported, and shapes do not snap to it. Boundary: the _Pixel Grid_ marks integer positions only; the Design Grid also shows the recommended proportions of an icon. _Avoid_: "overlay", "icon grid". See [`canvas-chrome.md`](./canvas-chrome.md).

**Padding** — In the _Design Grid_, the outer band, 1 unit wide, that no stroke should paint into. Distinct from the padding ring of the _Artboard_, which lies outside the icon.

**Path Boundary** — In the _Design Grid_, the dashed square 2 units inside the icon's edge. With a stroke of 2, a path on it paints exactly up to the _Padding_.

**Keylines** — The four basic shapes in the _Design Grid_ (landscape, portrait, square, circle) that icons are sized against, so that they look equally large side by side. They mark the centre of the stroke, not its outer edge.

**Spacing Gauge** — The circle at the centre of the _Design Grid_, 2 units in diameter: the smallest gap to leave between two strokes.

**Snap to Pixel Grid** — The session-local setting under which pointer gestures place shapes on the integer positions the _Pixel Grid_ draws. On by default. Moving aligns the top-left corner of the moved shapes' shared _Bbox_, so a shape off the grid lands on it. Boundary: the _Pixel Grid_ only shows the positions; toggling the setting changes no shape and is not a _History Entry_.

**Island** — One of the two floating panels at the sides of the window. The left one holds the sections Icons and Layers, the right one Position, Layout, Corners, Fill, Stroke and Export. Each section folds on its own and then shows its value in the title row. An island shrinks to a _Strip_ with the button in its title row; `.` toggles both. Which sections are folded and which islands are shrunk survives a reload and is not a _History Entry_. Boundary: the toolbar and the _Canvas Settings Bar_ float too, but are bars, not islands. _Avoid_: "sidebar". See [`canvas-chrome.md`](./canvas-chrome.md) § Islands.

**Strip** — A shrunk _Island_: 44px wide, with one icon per section. It is the same element, not a second one. A click on an icon opens the island and that section, and highlights the section for a moment.

**Canvas Settings Bar** — The bar centred at the top of the window, in the row of the top bar, holding settings for working on the canvas, such as _Snap to Pixel Grid_ and the _Design Grid_. Boundary: the toolbar chooses the tool, the right _Island_ edits the selected shapes; the bar does neither.

## Rendering

**Element Tree** — The single icon-to-SVG translation layer (`iconElements` / `shapeToElement` in `src/lib/svg/shapeElement.ts`), consumed by the canvas printer and both export printers. Adding a shape type touches the tree once, never the printers. See [`export.md`](./export.md).

## Interaction

**Gesture** — A transient, draft-sourced interaction with a `null → populated → null` draft lifecycle; pointer-driven (Drag-to-Draw, Drag-to-Select, Drag-to-Move, Resize) or keyboard-driven (Nudge). Non-gestures: tool switches, hover affordances, overlay visuals. See [`gestures.md`](./gestures.md).

**Gesture Registry** — The one place that decides, per kind of _Active Gesture_ and with an exhaustive match, what the canvas shows (displayed selection bbox, each shape as rendered) and whether it is _Frozen_ (`src/store/atoms/gestures/registry.ts`). Its two inputs are the _Active Gesture_ and the _Paint Preview Draft_. See [`gestures.md`](./gestures.md).

**Drag-to-Draw** — Creating a new shape by press-drag-release; start and end point determine the geometry. Distinct from _Drag-to-Move_ (translates) and _Drag-to-Select_ (selects). See [`shapes.md`](./shapes.md) § Drawing Tools.

**Drag-to-Select** — The marquee gesture from a press on empty canvas with the _Select tool_; commits replace (or Shift at the `down`: symmetric-difference) selection on the `up`. A cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch) commits nothing. See [`gestures.md`](./gestures.md).

**Drag-to-Move** — Translating the selected shapes by dragging one of them, the click-and-move fragment of the _Select Tool_; the _Move Set_ is captured at `drag-start`, one `moveSelectionCommand` commits on the `up`. Dragging an unselected shape (with or without Shift) is _select-and-move_: the draft, derived from the tool state, carries the pending selection until the `up`, then one `selectAndMoveCommand` moves and selects as a single _History Entry_ (ADR 0002). A cancel (Escape, `pointercancel`, blur, a hidden tab, a tool switch), below the threshold included, still commits the pending selection as one selection step. See [`gestures.md`](./gestures.md).

**Layer Reorder** — Changing z-order via the Layers panel: _Drag-to-Reorder_ plus the four Z-order shortcuts. Panel top = front = last array index; not a registry gesture. See [`commands.md`](./commands.md) § Layer Reorder.

**Drag-to-Reorder** — The pointer sub-interaction of _Layer Reorder_: drop a layer row at a new gap; a selection moves as one contiguous block, a single `moveShapeBlockCommand` commits on drop.

**Click-Fallback** — What a sub-threshold pointer down/up (< 3 screen px, < 5 on a resize handle) does instead of the gesture: draw inserts a default-size shape, select clears (Shift: no-op), move runs click-to-select semantics, resize does nothing. See [`gestures.md`](./gestures.md).

**Nudge** — The keyboard translation gesture via arrow keys; accumulates across auto-repeat and commits one `moveSelectionCommand` once the last arrow key is up. A fragment of Select and of every drag tool; the tool stays active. The _Keyboard Router_ feeds it. See [`tools.md`](./tools.md). Distinct from _Drag-to-Move_ (pointer-driven). See [`gestures.md`](./gestures.md).

**Translation Gesture** — A gesture translating shapes by a uniform `{ dx, dy }`: _Drag-to-Move_ (`move`) and _Nudge_ (`nudge`), whose _Active Gesture_ cases carry a _Translation Draft_. Distinct from gestures producing per-shape geometry or a selection (Resize, Draw, Marquee). See [`gestures.md`](./gestures.md).

**Translation Draft** — The shared type `{ ids, dx, dy, selection? }` carried by the `move` and `nudge` cases of the _Active Gesture_; `ids` is frozen at gesture start. Derived from the tool's state, never written. `selection` is the pending selection of a select-and-move, shown by `selectedIdsAtom` until the gesture ends.

**Move Draft / Nudge Draft** — See _Translation Draft_: the `move` case, derived from the Select tool's `moving` state, and the `nudge` case, derived from the active tool's `nudging` state. Never written.

**Gesture Sampler** — The helper (`createGestureSampler`) that caches the screen-to-viewBox CTM once and throttles pointer samples to ≤1 per animation frame. It lives in the _Canvas Input Dispatcher_, one per press and one for hover, and throttles `drag` and `hover`. See [`gestures.md`](./gestures.md).

## Tools

**Canvas Input Dispatcher** — The entry for pointer events on the canvas (`src/features/canvas/input/`). It decides what is canvas, captures the pointer, hit-tests at the `down` and for `hover`, applies the drag threshold, throttles `drag` and `hover` per frame, sends _CanvasEvents_ to the active tool and applies its transitions. It owns one-shot, `switchTool`, the cancel sources (Escape, `pointercancel`, `lostpointercapture`, window blur, a hidden tab, a tool switch) and the _Escape Ladder_. It drives every tool in `TOOL_REGISTRY`. See [`tools.md`](./tools.md) § Canvas Input Dispatcher.

**Escape Ladder** — The dispatcher's three rungs for Escape (`runEscapeLadder`), first match wins: cancel a busy tool, switch to Select, clear the selection. See [`gestures.md`](./gestures.md) § Cancellation & Escape Priority.

**CanvasEvent** — A normalised canvas input event without DOM: `down`, `drag-start`, `drag`, `up`, `hover`, `leave`, `key-down`, `key-up`, `cancel`. The only input a tool sees. See [`tools.md`](./tools.md) § Event Model.

**Select Tool** — The default tool (`ToolId` `'select'`, hotkey `V`, a toolbar button) in `TOOL_REGISTRY`. A sticky tool whose reducer composes gesture fragments: the marquee (_Drag-to-Select_), click and move (_Drag-to-Move_), resize and nudge, plus the canvas half of the _Hover Highlight_ in `idle` and on a pressed shape. Its canvas cursor is `default`, and the handle's resize cursor while a handle is pressed or resizing. See [`tools.md`](./tools.md) § Select.

**Hover Highlight** — The outline on the shape under the pointer, shown on the canvas (`HoverHighlightOverlay`, no handles) and as the hover style on its layer row. Its source is either the canvas hover, kept by the Select tool in `idle` from `hover` and `leave` events and on the pressed shape until the press selects it, or the layers-panel hover of a row; `effectiveHoveredShapeIdAtom` merges both and shows nothing for a selected, hidden or locked shape or while a draft freezes. A draw tool keeps no hover. Not a gesture. See [`tools.md`](./tools.md) § Canvas Hover.

**Hit** — What lies under the pointer at `down` or `hover`: empty canvas, a shape or a resize handle. A locked shape is never hit: it renders `pointer-events="none"`, so a press on it hits what lies below.

**Tool Reducer** — A tool's transition function `(state, event, read) → Tool Transition` over an explicit state union keyed by `s`. Pure: it reads through `read` and changes the store only through the commits it returns. See [`tools.md`](./tools.md) § Tool Contract.

**Tool Transition** — A new tool state plus the commits to apply after writing it (`to`, `stay`, `commit`). The transition applier writes the state first, then the commits in order, then runs the one-shot compare. Replaces _ToolCtx_.

**Gesture Fragment** — The states, transitions, gesture case (`xGestureOf(state, read)`) and cancel rule of one gesture, embedded in one or more tools; e.g. the draw fragment (`pressing`, `drawing`) of every drag tool. See [`tools.md`](./tools.md) § Gesture Fragments.

**Keyboard Router** — The only `keydown`/`keyup` listener in our own code (`useGlobalShortcuts`). It ignores an Escape that belongs to an open beui overlay. It routes any other key to `bypassEditable` bindings while an editable target has focus, else to the active tool when its `capturesKey` takes it, else to the shortcut registry with the repeat filter. Escape never reaches a tool as a key. See [`tools.md`](./tools.md) § Keyboard Router.

**Busy** — A tool's own predicate `isBusy(state)`: true in every state but `idle`, below-threshold presses included. A busy tool owns the input: Escape cancels it, and a tool switch cancels it first. Distinct from _Frozen_: a press is busy but not frozen.

**Frozen** — The _Active Gesture_ is a move, resize, draw or nudge (`isFrozenAtom`): commands, a new _Live Edit_, undo and redo do nothing. It starts with the gesture at `drag-start` or the first arrow key, never at the `down`; a marquee and the _Paint Preview Draft_ do not freeze. Distinct from _Busy_.

## Geometry

**Rect** — Axis-aligned rectangle `{ x, y, width, height }` in viewBox units (`src/lib/geometry/rect.ts`). Distinct from `RectShape`, which is a _Rect_ plus style and identity.

**Bbox** — The smallest _Rect_ enclosing a shape's rendered geometry (`bboxOf`); deliberately geometry-only — excludes stroke width and transforms. Selection overlay, resize handles, and marquee hit-test all use this geometry-only bbox; click selection picks up painted strokes natively via pointer events, so no visual-bounds bbox is needed.

**Selection bbox** — The union of the _Bbox_ of every selected shape (`bboxOfMany`), or `null` when empty; the anchor for selection-bound visuals.

**Resize Handle** — One of 8 circles around the _Selection bbox_ (4 corners, 4 edge midpoints), screen-size-constant at every zoom. See [`gestures.md`](./gestures.md) § Resize.

**Resize Anchor** — The point diametrically opposite the dragged _Resize Handle_; stays fixed during the resize.

**Geometry Override** — A gesture's replacement for a stored shape, carried as a whole shape with the same id. The canvas renders it in place of the stored shape and the release commits it. It relies on the canvas being _Frozen_, so the stored shape cannot change underneath it. Carried only by the `resize` case of the _Active Gesture_. See [ADR 0004](./adr/0004-gestures-replace-whole-shapes.md).

**Resize Draft** — The _Geometry Overrides_ (`Record<id, Shape>`) carried by the `resize` case of the _Active Gesture_, derived from the Select tool's `resizing` state; one `resizeShapeCommand` commits on the `up`, any cancel commits nothing. See [`gestures.md`](./gestures.md).

**Move Set** — The subset of the selection (or of the pending selection) that actually translates in a _Drag-to-Move_: selected ∩ _Selectable Shapes_, frozen at `drag-start`. An empty Move Set keeps the press a press.

## Fill

**Fill Section** — The properties-panel section (`FillSection.tsx`) for fill editing, rendered directly above the Stroke section (panel order: Position → Layout → Corners → Fill → Stroke, Export pinned at bottom). Visible when the selection is non-empty. Exposes a presence tri-state derived from the selection: `none` (no selected shape has a fill — header shows "+"), `some` or `all` (single full-width color control visible, header shows "−"). See [`state.md`](./state.md) § Selection-Fill Atom.

## Stroke

**Stroke Section** — The properties-panel section (`StrokeSection.tsx`) for stroke editing, visible when the selection is non-empty. Exposes a presence tri-state derived from the selection: `none` (no selected shape has a stroke — header shows "+"), `some` or `all` (controls visible, header shows "−"). See [`state.md`](./state.md) § Selection-Stroke Atom.

**Color Control** — A generic, parametrized color-editing component (`ColorControl.tsx`) that combines a `SwatchInput` trigger, an HSV _Color Picker_ popover, and a _Color Slots_ palette. Receives its channel-specific dependencies as props: a selection-paint summary atom, preview/commit/clear action atoms, a shared palette atom, and display labels. `StrokeColorControl` and `FillColorControl` render it with their channel-specific atoms.

**Color Slots** — A row of ten session-local color swatches shared across paint channels, backed by `colorSlotsAtom`. Three click modes: empty slot stores the working color, filled inactive slot applies that color, filled active slot tracks picker edits. Slot state is UI state — not undoable, not persisted. The generic `ColorControl` component receives the slots atom as a prop, so stroke and fill pickers share the same palette. See [`state.md`](./state.md) § Color Slots.

**Color Picker** — The custom HSV picker (saturation/value pad, hue slider, hex field) that opens in a Popover inside a _Color Control_ when editing begins; replaces the browser-native `<input type="color">`. The whole open session feeds the _Paint Preview Draft_; one commit command fires on deliberate close (a press outside, focus that moves outside, the swatch or the close button), while Escape first discards uncommitted text and then reverts — one undo step per visit. See [`gestures.md`](./gestures.md) § Paint Preview Draft.

**Paint Preview Draft** — A paint-merging draft (`paintPreviewDraftAtom`) holding per-shape `PaintOverride` entries (optional `fill` and/or `stroke`; stroke width steps through a _Live Edit_ instead). The only written draft and one of the _Gesture Registry_'s two inputs: `renderedShapeAtom` merges its paint attributes rather than geometry, it does not freeze commands (deliberately closing the _Color Picker_ clears the draft, then dispatches the command), and it blocks a nudge from starting. See [`gestures.md`](./gestures.md) § Paint Preview Draft.

## Corners

**Corner Style** — The interpolation mode for a rect's corners: `'rounded'` (circular arcs) or `'smooth'` (superellipse Béziers), stored in `corners.style`; drives the rect-vs-path routing. Distinct from `radii`, which controls corner size. See [`shapes.md`](./shapes.md).

**Smoothing** — A 0–100 blend factor from circular arc toward a full superellipse quadrant; only effective when the _Corner Style_ is `'smooth'`.

**Squircle** — A rect with _Corner Style_ `'smooth'` and _Smoothing_ > 0 — a rendering mode of `rect`, not a distinct shape type.

**Corners Section** — The properties-panel section (`CornersSection.tsx`) grouping radius, _Corner Style_, and _Smoothing_ controls; shows MIXED when a multi-selection disagrees.

## Selection

**Selection** — The set of selected shape IDs in `selectedIdsAtom`: deduplicated, z-order-sorted, session-local; every effective change is one _History Entry_, except while the active icon's redo stack is non-empty (then it is written without an entry, see _Selection-Command_). Remembered per icon: `selectedIdsAtom` shows the _Active Icon_'s selection, switching back to an icon restores its selection (stale ids dropped), a new icon starts empty and deleting an icon discards it. Distinct from _Selection bbox_ (the geometric envelope). See [`state.md`](./state.md).

**Selectable Shape** — A shape qualifying for user-driven selection: `visible && !locked`. Both marquee and click selection consult this predicate; programmatic selection bypasses it.

**Marquee Draft** — The `marquee` case of the _Active Gesture_: the rectangle of a _Drag-to-Select_, its preview selection ids and `additive`, derived from the Select tool's `marquee` state (nothing writes it); absent below the threshold. It does not freeze commands. The selection commits only on the `up`. See [`gestures.md`](./gestures.md).

**Selection-Command** — A command returning a new `selection` but no `icon`; its _History Entry_ leaves the icon axis untouched. Figma-style redo protection ([ADR 0002](./adr/0002-undo-history-per-icon.md)): it pushes an entry and clears redo only when the active icon's redo stack is empty; while redo is available the selection is just written (normalised), nothing is pushed and redo survives, so the next redo/undo pair behaves as if the click had not happened. An unchanged selection is never an entry. Distinct from a _Combined Command_, which always pushes and clears redo.

**Combined Command** — A command returning both `icon` and `selection` in one atomic _History Entry_ (e.g. `addShapeCommand`); one undo press reverts both axes. See [`commands.md`](./commands.md).

## Export

**Direct-Download Export** — Every export button is click = file download — no format toggle, preview, or clipboard step. The dispatch seam is `performExport(doc, target)`. See [`export.md`](./export.md).

**PNG Scale** — A viewBox multiple used as the raster size (1x/2x/4x); the filename carries the suffix (`icon@2x.png`). See [`export.md`](./export.md).

**Sticky Export Target** — The last-triggered export format (`exportTargetAtom`), re-triggered by Mod+Shift+E; session-local and project-global. See [`export.md`](./export.md).

**Export Parity** — The invariant that exported output renders identically to the canvas content minus editor chrome, and that SVG and TSX are structurally identical. See [`export.md`](./export.md).

## Fields

**NumberInput** — The labeled numeric property field (`src/components/NumberInput.tsx`) with a draft-then-commit buffer for typing: one `onCommit` on Enter/blur, then the buffer follows the next `value` even while focused; typing never previews. Arrow keys step (Shift ×10, Alt fine) from a parseable typed buffer, else from `value`. With `onStepRun` the steps form a _Step Run_: the first arrow keydown begins it, every step calls `onCommit`, and the field displays the owner's `value` until the run ends — it never shows a value the owner did not store, so the owner must store synchronously. The run callback replaces the former step and preview-end callbacks; without `onStepRun` each step calls `onCommit` on its own. An absent `value` leaves the field empty with a `placeholder` and makes steps a no-op; an empty or unparseable entry restores `value`. Value-neutral — knows nothing about shapes, commands or history.

## History

**History Entry** — One record on an icon's undo/redo stack: `label`, `before`/`after` _Icon_ snapshots, `selectionBefore`/`selectionAfter`. Covers both axes so selection rides on the same timeline as the icon's edits. Every icon has its own stacks; adding, deleting and switching icons are not entries, renaming one is an entry on that icon's stack. May cover a whole _Live Edit_. See [`state.md`](./state.md) and [ADR 0002](./adr/0002-undo-history-per-icon.md).

**Live Edit** — An edit that writes the document on every change while it is open and ends as at most one _History Entry_. Each change is computed from the document as it stood when the edit began, so stepping back past a clamp restores the original exactly. It ends by commit (one _History Entry_, none if the document is back where it began) or by revert (document restored, history untouched). Distinct from a _Gesture_, which previews through a draft and leaves the document untouched until it commits. _Avoid_: "live preview" for draft-based previews. See [`commands.md`](./commands.md) § Live Edit and [ADR 0001](./adr/0001-live-edits-write-the-document.md).

**Step Run** — The keyboard trigger of a _Live Edit_ in a numeric property field, from the first arrow-key press until no arrow key is held. Blur commits it, Escape while a key is held reverts it.

**Active Gesture** — What the active tool is doing as data (`activeGestureAtom`, `ActiveGesture` in `src/store/atoms/gestures/activeGesture.ts`): a union on `kind` (`move`, `nudge`, `resize`, `draw`, `marquee`) or `null`, derived through `tool.gesture(state, read)` and the registered tool view. While a freezing one runs the canvas is _Frozen_; a marquee is an active gesture that does not freeze. Escape cancels (a separate mechanism from undo). See [`gestures.md`](./gestures.md).
