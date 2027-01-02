# Tools

How canvas input reaches a tool and how a tool turns it into commits. A **tool** is a reducer over an explicit state union: it receives normalised `CanvasEvent`s, returns its next state plus the commits to apply, and every canvas draft is derived from that state. The full design is spec #274 (Canvas Input Dispatcher & Tool State Machines); this doc grows with each slice of it.

**Status.** The contract, the transition applier, the draw fragment and the Canvas Input Dispatcher exist. The dispatcher drives the Rect tool (`createDragTool` builds its reducer) and every pointer gesture of the Select tool: marquee, click and move, resize. Select is the default tool (`activeToolAtom === 'select'`). No old pointer path remains, so the dispatcher stops no event (I2). Select and every drag tool carry the nudge fragment, which the Keyboard Router feeds with arrow keys. Every canvas draft is derived from tool state, and so is the canvas half of the Hover Highlight.

The invariants I1 to I11 are in `.claude/rules/canvas-input.md`.

## Event Model (`src/features/canvas/input/events.ts`)

```ts
type Hit =
  | { kind: 'empty' }
  | { kind: 'shape'; id: string }
  | { kind: 'handle'; position: HandlePosition }

type PointerInfo = { point: Vec2; screen: Vec2; mods: Modifiers; pointerId: number }
type KeyInput = { key: string; code: string; mods: Modifiers } // code: the physical key (KeyboardEvent.code)
type CancelReason = 'escape' | 'pointercancel' | 'deactivate' | 'blur'

type CanvasEvent =
  | ({ type: 'down'; hit: Hit; heldKeys: readonly KeyInput[] } & PointerInfo)
  | ({ type: 'drag-start'; origin: PointerInfo; hit: Hit } & PointerInfo)
  | ({ type: 'drag' } & PointerInfo)
  | ({ type: 'up'; wasDrag: boolean } & PointerInfo)
  | ({ type: 'hover'; hit: Hit } & PointerInfo)
  | { type: 'leave' }
  | ({ type: 'key-down'; repeat: boolean } & KeyInput)
  | ({ type: 'key-up' } & KeyInput)
  | { type: 'cancel'; reason: CancelReason }
```

`point` is in viewBox units, `screen` in client pixels (thresholds are measured there). The protocol a tool can rely on:

- Primary button only, one pointer at a time. A second `pointerId` never reaches the tool.
- `down` once per press. `drag-start` at most once, when the pointer is `dragThreshold(state)` screen px (Euclidean) away from the `down`; tools never see sub-threshold moves. `drag` only after `drag-start`, at most once per frame. `up` exactly once, unless a `cancel` came first; after a `cancel` nothing more of that pointer arrives.
- `hover` only while no pointer is pressed, at most once per frame. `leave` when the pointer leaves the Artboard or moves onto chrome inside it.
- A modifier change without pointer motion produces no event: Shift and Alt take effect on the next pointer frame.
- Escape never arrives as a key, only as `cancel('escape')`. Every cancel reason means the same thing: leave the busy state. The reason is for logs and tests.

## Canvas Input Dispatcher (`src/features/canvas/input/`)

`attachCanvasDispatcher` (`dispatcher.ts`), mounted by `useCanvasDispatcher` in the Artboard, is the entry for pointer input on the canvas. It turns DOM events into `CanvasEvent`s for the active tool and applies the returned transitions through `sendToTool` (`activeTool.ts`).

- **What is canvas.** A press counts only when `isCanvasTarget(target)` holds (`hitTest.ts`): the target is the Artboard `div` itself (the padding ring) or lies inside the `<svg>`. Any other press inside the Artboard is chrome: no capture, no event, no stop (G-07). See [`canvas-chrome.md`](./canvas-chrome.md).
- **Pointer.** `pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `lostpointercapture` and `pointerleave` are listened for in the capture phase on the Artboard, `contextmenu` in the bubble phase. A press takes pointer capture on the Artboard and tracks one `pointerId` and the primary button; other pointers are ignored until it ends (R-12, G-06). The dispatcher never calls `stopPropagation()`: a canvas press still reaches listeners outside the canvas, such as the color picker's dismiss on `window` (S-08).
- **Hit-test.** At the `down`, `target.closest('[data-hit]')`: `data-hit="shape"` + `data-id` on each shape's `<g>` (`ShapeRenderer`), `data-hit="handle"` + `data-handle-hit` on the handle hit area (`ResizeHandles`), nothing means `empty`. Paint order gives the priority handle > shape > empty. Hidden shapes render nothing; locked shapes render `pointer-events="none"`, so a press on one hits the shape below it or the empty canvas (S-21). A locked shape is never hit. `ShapeRenderer` has no pointer props (I1).
- **Threshold.** After the `down` transition the dispatcher reads `dragThreshold(state)` and sends `drag-start` once the pointer is that far (screen px, Euclidean) from the `down`. A release past it before any frame sends `drag-start` at the release point, then `up`. `up.wasDrag` tells click from drag.
- **Hover.** A `pointermove` with no press and no button held goes through its own Gesture Sampler: at most one `hover` per frame, with the latest point, modifiers and the hit of its target (same `[data-hit]` lookup as the `down`, G-03). A move onto a target that fails `isCanvasTarget` and `pointerleave` from the Artboard send `leave` at once and drop a pending `hover` (H-05). A `down` drops a pending `hover` too, so moves while a pointer is pressed never produce one, before `drag-start` included. `pointerleave` during a press sends nothing.
- **Sampler.** `pointermove` goes through a Gesture Sampler on the injected `FrameScheduler` (`requestAnimationFrame` in the app): at most one `drag-start`/`drag` per frame, with the latest point and modifiers, and the CTM cached at the `down`. The `up` uses the exact release point.
- **Cancel sources.** The dispatcher sends `cancel` to a busy tool only:

  | Source                                                                                                                                                               | Reason          |
  | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
  | Escape Ladder, rung 1                                                                                                                                                | `escape`        |
  | `pointercancel`                                                                                                                                                      | `pointercancel` |
  | `lostpointercapture` while a press is live (a safety net; the dispatcher clears its press before releasing the capture, so the event after a normal `up` is ignored) | `pointercancel` |
  | `switchTool`                                                                                                                                                         | `deactivate`    |
  | `window` `blur`, `visibilitychange` to `hidden` (`document`)                                                                                                         | `blur`          |

  After any cancel the rest of that pointer's events are dropped and the capture is released: before each event the dispatcher checks that the tool that took the press is still active and busy (R-10, G-08).

- **A throwing transition.** If `reduce` or one of its commits throws, `sendToTool` writes the tool's `initial` state (`resetToolState`), the dispatcher releases the capture and drops the rest of that pointer's events as after a `cancel`, and the error is rethrown. A tool stuck in a drafting state would keep its derived draft and with it the command freeze until a reload; the rethrow keeps the bug visible.
- **`contextmenu`** on the Artboard is prevented while the active tool is busy (R-13).
- **Cursor.** `canvasCursorAtom` is `cursor(state)` of the active tool, set inline on the Artboard (G-04). Select returns the handle's resize cursor in `pressing-handle` and `resizing`, because the capture on the Artboard hides the handle's own CSS cursor, and `default` everywhere else, `moving` included (S-37). Both read `RESIZE_CURSOR` (`src/features/canvas/resizeCursors.ts`); the handle keeps its CSS cursor for `idle`, where no capture is active.
- **One-shot.** `sendToTool` passes `oneShot` from the `ToolDescriptor`; when the applier reports `completed` (the active icon changed), it calls `switchTool(store, 'select')` (R-07, R-08). Nudge transitions are excluded, so a draw tool stays active after a nudge (K-06).

### Switching tools

`switchTool(store, id)` (`activeTool.ts`) sends `cancel('deactivate')` to a busy tool, resets the outgoing tool to its `initial` state (it is idle by then, so this only drops a stale hover), then writes the active tool. `activeToolAtom` (`ToolId`, default `'select'`) is a read-only view; its writable atom is private to `activeTool.ts`, so the module's exports enforce I10. The toolbar (one button per `TOOL_REGISTRY` entry), the tool hotkeys (`V`, `R`), one-shot and the Escape ladder call only `switchTool`.

### Escape Ladder

The ladder belongs to the dispatcher: `runEscapeLadder(store)` (`input/escapeLadder.ts`). `canvas.escape` stays in the binding table (`canvas/bindings.ts`) for its hint and only calls the ladder; it keeps no rung of its own. The first matching rung runs and the press ends there:

1. **Rung 1.** The active tool is busy (`cancelActiveTool(store, 'escape')`): it gets `cancel('escape')`, nothing else runs. A press below the threshold included: a Rect press ends and the tool stays active (R-09), a Select press on empty canvas ends and the selection stays (S-07, K-01).
2. **Rung 2.** A tool other than Select is active → `switchTool(store, 'select')`, the selection stays (K-02).
3. **Rung 3.** The selection is not empty → `clearSelectionCommand`, one entry (K-03).

Rung 1 covers a nudge as well: one Escape during a nudge cancels it and nothing else (K-01, K-08).

### Keyboard Router

The only `keydown`/`keyup` listener in our own code (I9). It lives in `useGlobalShortcuts` (`src/features/shortcuts/useGlobalShortcuts.ts`, on the listener allowlist in `eslint.config.js`), mounted once by `App`. The allowlist has two more entries: `src/components/primitives/overlay/`, whose layer code tells the router which keys an open overlay keeps, and the vendored `src/components/ui/beui/`, because the tooltip listens for keys itself. The shortcut registry (`src/features/shortcuts/registry.ts`) is a table of key, action and hint, without a listener of its own. Two checks come before any routing. A key that belongs to an open beui overlay is ignored: an Escape that a layer answers (`anyLayerOwnsEscape`, `src/components/primitives/layers.ts`), and any other key while a focus trap is open (`anyLayerTrapsKeys`). See [`gestures.md`](./gestures.md) § Overlay Escape interception. The arrow keys, Home, End, PageUp and PageDown are ignored too when the focus is on a `role="slider"` or `role="radio"` element (`isNavigationInControl`, `match.ts`), with a modifier too, because they move its value or the focus there. Any other `keydown` is routed in a fixed order:

1. **Editable focus** (`isEditableTarget`): only bindings with `bypassEditable` (K-09). The tool never sees the key.
2. **The active tool.** Escape is never offered. Otherwise `sendKeyToActiveTool` (`input/activeTool.ts`) asks `capturesKey(state, { key, code, mods })`; a captured key goes to the tool as `key-down`, auto-repeat included (`repeat: true`). If the tool took it — its state changed or it is still busy — the key is `preventDefault`ed and goes no further. A captured key the tool leaves in `idle` as the same object (an arrow key with nothing to nudge) falls through.
3. **The registry bindings**, first match wins, with the repeat filter: an auto-repeated `keydown` runs no binding. `canvas.escape` calls the Escape Ladder. `canvas.toggleSnapToPixelGrid` (`Shift+G`, matched on the key `g` or the code `KeyG`) flips _Snap to Pixel Grid_. During draw, move and resize the tool captures `G` (§ Hold G), so `Shift+G` never reaches the binding there. `canvas.toggleDesignGrid` (`Shift+K`, matched on the key `k` or the code `KeyK`) shows and hides the _Design Grid_; no tool captures `K`, so it also runs during a gesture, and the held Shift still applies the gesture's own Shift behaviour. Like every binding without `bypassEditable` neither fires in an editable field, so a capital G or K typed into a name enters the letter.

A `keyup` goes only to a busy tool that captures the key, wherever the focus is, so a held-key gesture always ends. A key-up of a key the tool no longer holds — after a cancel — finds it in `idle` and goes nowhere.

The router also records which keys are down outside editable fields (`trackHeldKey`, `input/heldKeys.ts`), and the dispatcher puts them on the `down` as `heldKeys`. A window blur, a hidden tab and the release of Cmd (macOS sends no key-up for keys released while it is down) clear the record.

`AlertDialog` and the Color Picker popover are beui overlays, so the router leaves their Escape alone (K-10). While the dialog is open it leaves every other key alone too, because the dialog traps the focus. The popover has no trap, so shortcuts keep running with the focus in it. No component stops a key to keep it from the router: a new overlay registers as a layer through `useDismiss` or `useFocusTrap`, and a new control that navigates with the arrow keys takes one of the two roles or gets its role added to `isNavigationInControl`. A new held-key gesture is a fragment whose `capturesKey` takes its keys; it adds no listener.

## Tool Contract (`src/features/toolbar/tools/types.ts`)

```ts
type Read = <V>(atom: Atom<V>) => V
type Transition<S> = { state: S; commits: readonly Commit[] }

interface Tool<S extends { s: string }> {
  id: ToolId
  initial: S
  reduce(state: S, ev: CanvasEvent, read: Read): Transition<S>
  isBusy(state: S): boolean // true in every state but idle, presses included
  gesture(state: S, read: Read): ActiveGesture | null // null in idle and press states
  capturesKey(state: S, input: KeyInput): boolean
  dragThreshold(state: S): number // screen px
  cursor(state: S): string // the complete canvas cursor
  hoveredId(state: S): string | null // the shape the canvas highlights as hovered
}

commit(command, payload) // typed pairing of a command atom and its payload
to(state, ...commits) // move to another state
stay(state, ...commits) // keep the state object; nothing is stored
```

- `gesture` describes the tool's _Active Gesture_ as data (`ActiveGesture` in `src/store/atoms/gestures/activeGesture.ts`: `move`, `nudge`, `resize`, `draw`, `marquee`). Each fragment exports its case (`moveGestureOf`, `nudgeGestureOf`, `resizeGestureOf`, `drawGestureOf`, `marqueeGestureOf`), and the tool composes them with an exhaustive `match`. The marquee case carries its preview ids, computed with `read`, because the store may not import `marqueeSelection`.
- `reduce` returns data. A commit is the only effect: no `ctx`, no `setDraft`, no store writes, no DOM, no module variables (I3).
- `read` is `store.get`, and every read sees the store as it was before the transition.
- A tool reads the store for a gesture only at the transition that starts its draft and at the gesture's end. Press states hold pointer and key input only (I11), so a command that runs during a press (a field's blur commit, Delete) is neither frozen nor overwritten by a stale snapshot.
- Reducers match in two levels with ts-pattern (I7): the outer `match(state)` covers every `s` and ends in `.exhaustive()`; the inner `match(ev)` may end in `.otherwise(() => stay(state))`. No tuple match on `[state, ev]` with a catch-all.
- A tool does not know whether it is one-shot. Its `ToolDescriptor` in `TOOL_REGISTRY` carries `mode`, and the applier acts on it.

## Tool State and the Transition Applier (`src/features/canvas/input/applyTransition.ts`)

Each tool owns one typed state atom, created lazily per tool object: `toolStateAtom(tool)` returns it read-only. Only this module writes it (I10), so keep the tool object as created (spreading it creates a different key).

- `applyTransition(store, tool, transition, { oneShot })` writes the state **first**, then applies the commits **in list order**, then runs the **one-shot compare**: it returns `{ completed: true }` when `oneShot` is set and `activeIconAtom` holds a different reference than before the transition. Writing the state first means a transition into `idle` has already cleared its derived draft, and with it the command freeze, before its own commit runs. A `stay` with the same object stores nothing.
- `sendToolEvent(store, tool, ev, options)` reduces from the stored state with `read = store.get` and applies the result.

The one-shot compare is the predicate `createCommand` already computes, lifted to a transition: a no-op, frozen or redo-protected commit keeps the reference, so a one-shot tool stays active (R-08). The dispatcher acts on `completed` by switching to Select. A transition out of `nudging` never reports `completed`: the nudge is not the tool's own work, so a draw tool stays active after one.

## Tool View

The store reaches the active tool without importing features. `toolViewAtom` (`input/toolView.ts`) reads the active tool's `gesture(state, read)` and its idle hover (`canvasHoverAtom`); `registerToolView(toolViewAtom)` hands it to the store, where `activeGestureAtom` and `activeToolHoverAtom` read through it. The app (`src/main.tsx`), the Vitest setup (`src/test-setup.ts`) and the Storybook preview register it once; tests never register it themselves. A read before registration throws with a message naming `registerToolView`.

## Derived Drafts

A tool's gesture is derived from its state through `gesture(state, read)` and is `null` outside the gesture states of its fragments, so a tool back in `idle` leaves no gesture behind (I4, by construction). The _Gesture Registry_ decides per kind what the canvas shows and whether it freezes ([`gestures.md`](./gestures.md)). The freeze follows the gesture, not `isBusy`: a press is busy but not frozen.

## Gesture Fragments

A fragment is one gesture's states, transitions, derived draft and cancel rule, in its own file. A tool composes fragments: its outer `match(state)` handles `idle` and delegates every other state to the fragment that owns it.

### Draw (`drawFragment.ts`, built into every drag tool by `createDragTool`)

```ts
type DrawState =
  | { s: 'idle' }
  | { s: 'pressing'; origin: PointerInfo; invertSnap: boolean }
  | { s: 'drawing'; origin: PointerInfo; current: PointerInfo; snap: boolean; invertSnap: boolean }
```

```
idle     ──down (any hit)──► pressing                          R-14
pressing ──drag-start──────► drawing (snap setting read here)  R-02, I11
pressing ──up──────────────► idle + addShape(click fallback)   R-05 (snap setting read here)
drawing  ──drag────────────► drawing                           R-02..R-04
drawing  ──up──────────────► idle + addShape(geometryFromDrag) R-06
pressing, drawing ──cancel─► idle, no commit                   R-09..R-11
anything else ─────────────► stay                              H-03, R-12
```

- Threshold `DRAG_THRESHOLD_PX` (3), cursor `crosshair`. Arrow keys belong to the nudge fragment, which every drag tool embeds next to the draw fragment; `G` is captured from the press on (§ Hold G).
- **Snap to Pixel Grid.** The fragment snaps, not the tool config or the dispatcher, so every drag tool gets it. A drag reads `snapToPixelGridAtom` at `drag-start` and keeps it in `snap` for the rest of the drag; a click reads it at the `up`. With `snap` on, the start and end points are rounded to the nearest integer (`snapPoint`, `src/lib/geometry/snap.ts`) before `geometryFromDrag` runs, so Shift squares and Alt centres on grid points; the click fallback rounds the press point. The geometry keeps its minimum size of 1. With `snap` off the points pass through unchanged. Holding `G` (§ Hold G) inverts `snap` for the end point only; the start point keeps the rounding the setting gave it, and a click ignores `G`.
- The `draw` case (`drawGestureOf`) carries `buildShape(geometryFromDrag(start, end, current.mods), styleDefaults)` (points snapped as above) with `DRAFT_SHAPE_ID`, only in `drawing`. `DraftLayer` renders it, and it freezes commands.
- Draft and commit share one geometry function, so the draft shows exactly what the `up` commits. The commit reads `styleDefaultsAtom` at the `up` and leaves the `id` to `addShapeCommand`, which also selects the new shape.
- `createDragTool(config)` keeps the `DragToolConfig` of [`shapes.md`](./shapes.md) § Drawing Tools.

### Marquee (`marqueeFragment.ts`, embedded in Select)

```ts
type MarqueeState =
  | { s: 'pressing-empty'; origin: PointerInfo }
  | {
      s: 'marquee'
      origin: PointerInfo
      current: PointerInfo
      additive: boolean
      base: readonly string[]
    }
```

```
idle           ──down(empty)──► pressing-empty                        S-01 (secondary buttons never arrive)
pressing-empty ──up──────────► idle + clearSelection without Shift   S-02, S-03
pressing-empty ──drag-start──► marquee (Shift from the down, base selection read here)  S-06, I11
marquee        ──drag────────► marquee                                S-04
marquee        ──up──────────► idle + selectShapes(hits at the release point)  S-05, S-06
pressing-empty, marquee ──cancel──► idle, no commit                   S-07
anything else ─────────────────► stay
```

- Threshold `DRAG_THRESHOLD_PX` (3). A press holds pointer input only; the base selection is read at `drag-start`, the shapes at the `up` (I11).
- The `marquee` case (`marqueeGestureOf`) exists only in `marquee`, so no rectangle shows below the threshold. `marqueeSelection` computes the hit set for the preview (`previewIds`) and the commit alike. The marquee does not freeze commands, so a field's blur commit during a marquee goes through (S-08).

### Click and move (`clickMoveFragment.ts`, embedded in Select)

```ts
type ClickMoveState =
  | { s: 'pressing-shape'; origin: PointerInfo; id: string; invertSnap: boolean }
  | {
      s: 'moving'
      origin: PointerInfo
      current: PointerInfo
      ids: string[] // the Move Set, frozen at drag-start
      pending: string[] | null // the pending selection, read at drag-start
      snapReference: Vec2 | null // top-left of the Move Set's Bbox, read at drag-start
      snap: boolean // Snap to Pixel Grid, read at drag-start
      invertSnap: boolean // G is held (§ Hold G)
    }
```

```
idle           ──down(shape)───► pressing-shape                         S-10..S-14
pressing-shape ──up──────────────► idle + click semantics                S-10..S-12
               (shape no longer selectable, or wasDrag) ► idle, no commit  S-15
pressing-shape ──drag-start──────► moving (Move Set and pending selection read here)  S-13, S-14, I11
               (shape no longer selectable, empty Move Set) ► pressing-shape  S-15
moving         ──drag────────────► moving                                S-17
moving         ──up──────────────► idle + selectAndMove (pending) or moveSelection (dx ≠ 0 ∨ dy ≠ 0)  S-18
pressing-shape ──cancel──────────► idle + the pending selection, read here, as one step  S-19, S-20
moving         ──cancel──────────► idle + the pending selection, if any, as one step     S-19, S-20
anything else ───────────────────► stay
```

- Threshold `DRAG_THRESHOLD_PX` (3). The press holds pointer and key input only (origin with Shift, shape id, whether `G` is down); the selection, the Move Set and selectability are read at `drag-start`, the `up` and the `cancel` (I11).
- Click semantics: with Shift `toggleSelectionCommand(id)`, without it `selectShapesCommand([id])`, nothing when the shape already is the only selection.
- The _pending selection_ (`pendingSelectionFor`) is `null` when the pressed shape is already selected, otherwise `[id]`, or with Shift at the `down` the selection with `id` toggled in. The _Move Set_ is the pending selection, or the selection, filtered to _Selectable Shapes_.
- The press decides the selection, the gesture decides the geometry: every `cancel` (Escape, `pointercancel`, blur, a hidden tab, a tool switch) commits the pending selection as one `selectShapesCommand`, so a cancel never deselects and never moves.
- The `move` case (`moveGestureOf`) carries a _Translation Draft_ `{ ids, dx, dy, selection? }`, only in `moving`. `dx`/`dy` come from `computeMoveDraft` with Shift of the latest pointer frame (axis lock, S-17); the `up` recomputes them at the release point. `selection` carries the pending selection, which `selectedIdsAtom` shows while the move is live. The move freezes commands (G-01).
- **Snap to Pixel Grid.** `drag-start` reads `snapToPixelGridAtom` into `snap` and keeps the top-left corner of the Move Set's Bbox as `snapReference`, with snapping off too, since holding `G` can turn it on (I11); changing the setting mid-drag doesn't affect the drag. The Bbox comes from the frozen ids, never the selection bbox: during select-and-move that still describes the old selection, and it includes locked shapes. `computeMoveDraft` then corrects the pointer with `snapDragPoint` (`src/lib/geometry/snap.ts`) so the reference, moved by the drag, lands on an integer, and derives the delta from the corrected point. Shift picks the locked axis on the raw delta, before rounding, and the locked axis stays exactly 0; with snapping off the order stays quantize, then compare. The delta is quantized (the drift comes from the subtraction: `2 - 2.3` is `-0.2999999999999998`) and `-0` becomes `0`. Draft and `up` call the same function, so the draft shows what the `up` commits. Several shapes move by one delta and keep their spacing; arrow-key nudges never snap.
- One gesture at a time: the dispatcher ignores a `down` while the tool is busy (K-12), and only the active tool has a gesture, so `drag-start` never meets another live draft.

### Resize (`resizeFragment.ts`, embedded in Select)

```ts
type ResizeState =
  | { s: 'pressing-handle'; origin: PointerInfo; handle: HandlePosition; invertSnap: boolean }
  | {
      s: 'resizing'
      origin: PointerInfo
      current: PointerInfo
      handle: HandlePosition
      startBox: Rect // the visible selection bbox, read at drag-start
      shapes: readonly Shape[] // the selected shapes, read at drag-start
      snap: boolean // Snap to Pixel Grid, read at drag-start
      invertSnap: boolean // G is held (§ Hold G)
    }
```

```
idle            ──down(handle)──► pressing-handle                      S-30
pressing-handle ──up────────────► idle, no commit                      S-31 (O6)
pressing-handle ──drag-start────► resizing (selection, bbox and snap setting read here)  S-31, I11
                (empty selection) ► pressing-handle
resizing        ──drag──────────► resizing                             S-32
resizing        ──up────────────► idle + resizeShape at the release point  S-33
pressing-handle, resizing ──cancel──► idle, no commit, selection kept  S-34, S-36
anything else ──────────────────► stay
```

- Threshold `RESIZE_THRESHOLD_PX` (5) in `pressing-handle`, like Figma (O6): a handle click that wobbles a little never resizes. The draft measures from the `down`, so the first frame past the threshold already shows the full distance.
- The press holds pointer and key input only (origin, handle, whether `G` is down); the selected shapes and the visible selection bbox are read at `drag-start` (I11).
- The `resize` case (`resizeGestureOf`) carries the _Geometry Overrides_ of `computeResizeDraft` (`src/features/canvas/resizeGeometry.ts`): each shape's Bbox is scaled and rounded, and `fitShapeToBox` fits the shape into it, told which axes are flipped. It works with the anchor opposite the handle, Alt anchoring on the bbox centre, Shift locking the aspect ratio on corners, modifiers from the latest pointer frame (S-32). Non-null only in `resizing`; it freezes commands. The `up` recomputes them at the release point and `resizeShapeCommand` commits exactly those shapes; it writes no entry when nothing changed (S-33).
- **Snap to Pixel Grid.** `drag-start` reads `snapToPixelGridAtom` into `snap` and keeps it (I11). With it on, `computeResizeDraft` corrects the pointer with `snapDragPoint`, the reference being the dragged edge or corner of the start Bbox (`handlePoint`), so the dragged edge lands on an integer; the fixed edge stays where it is, even off the grid, and Alt keeps the centre fixed while the dragged edge snaps. Shift on a corner picks the dominant axis on the raw scale factors; that edge snaps and the other side follows from the ratio, possibly fractional. Several shapes scale with the shared frame, so only the frame snaps. Draft and `up` call the same function. With `snap` off the helper is skipped and nothing changes.
- **Minimum size.** Only a snapped resize has one, `MIN_SNAPPED_SIZE` (1, in `resizeGeometry.ts`, the one place to remove it once zero-size shapes are displayed), and only on the axes the handle changes. Below it the dragged edge takes the nearest grid position that leaves the frame at least 1 in size, on the side of the fixed edge (with Alt: the centre) the raw pointer is on, so dragging past the fixed edge still flips the shape. With Shift on a corner the minimum is the smallest snapped size whose shorter side is at least 1; a shorter side that starts below 1 doesn't shrink further. Shapes inside a multi-selection may become smaller than 1. The schema and the width and height fields still allow 0.
- No cancel commits anything: the selection was not touched by the press (S-34, S-36).

### Hold G (`invertSnap.ts`, in draw, click and move, and resize)

Holding `G` inverts _Snap to Pixel Grid_ for as long as the key is down; the stored setting doesn't change. The press states and the gesture states of draw, move and resize carry `invertSnap` (whether `G` is down). It starts from the `heldKeys` of the `down` (`isInvertSnapHeld`), so a `G` pressed before the pointer counts from the first frame, without waiting for an auto-repeat. Effective snapping is `snap !== invertSnap` (`effectiveSnap`), with `snap` the setting read at `drag-start`.

- **Keys.** `invertSnapCapturesKey` takes `G` from the press on, matched on the key (`g` or `G`) or the code `KeyG`, so Shift, and Alt where macOS's Option turns `G` into another character, still count. `Ctrl+G` and `Cmd+G` are not captured. Once `G` is down, its auto-repeats and its key-up are taken whatever the modifiers: pressing Ctrl during the drag must not open the browser's find bar, and the release must end the inversion. Idle, the marquee and the nudge don't capture `G`, so `Shift+G` there still toggles the setting.
- **Draft.** `key-down` and `key-up` set `invertSnap` (`withInvertSnapKey`), and the derived draft follows at once, without pointer movement. A `G` pressed between the `down` and the `drag-start` counts; the `up` commits what the draft shows.

### Nudge (`nudgeFragment.ts`, embedded in Select and in every drag tool)

```ts
type NudgeState = {
  s: 'nudging'
  ids: string[] // the Nudge Set, read at the first arrow key-down
  delta: Vec2 // accumulated, viewBox units
  held: readonly string[] // arrow keys currently down
}
```

```
idle    ──key-down(arrow), Nudge Set not empty, no other draft live ► nudging   K-06, I11
        (nothing selectable selected, or another draft live) ► idle, same object
nudging ──key-down(arrow)──────► nudging, the step accumulates (repeats included)  K-06
nudging ──key-up(arrow, others held) ► nudging                                  K-07
nudging ──key-up(last arrow)───► idle + moveSelection (dx ≠ 0 ∨ dy ≠ 0)         K-07
nudging ──cancel───────────────► idle, no commit                                K-08
nudging ──down, drag, hover, …─► stay                                           K-12
```

- **Keys.** `capturesKey` (`nudgeCapturesKey`) is true for `ArrowUp`, `ArrowDown`, `ArrowLeft` and `ArrowRight` in `idle` and in `nudging`, and false in every pointer state, below the threshold included: one gesture at a time (K-11). Escape is never captured; it arrives as `cancel`. In `idle` an arrow key with nothing to move returns the same state object, so the router can tell the key was not used.
- **Step.** 1 per key-down, Shift 10, Alt 0.1, Shift wins over Alt; modifiers are read from each key-down. Auto-repeat accumulates into the same run.
- **Store reads.** The first arrow key-down reads the selection filtered to _Selectable Shapes_ (the _Nudge Set_) and refuses to start unless `canStartNudgeAtom` holds (no _Active Gesture_, no open Paint Preview). Later key events read nothing; the Nudge Set stays frozen for the run (I11).
- **Gesture.** The `nudge` case (`nudgeGestureOf`) carries a _Translation Draft_ `{ ids, dx, dy }`, only in `nudging`. It freezes commands (G-01) and `renderedShapeAtom` carries its offset. Only the active tool can be nudging, because `switchTool` cancels a busy tool first.
- **Commit.** One `moveSelectionCommand` once the last held arrow key is up, none for a zero delta (K-07). The tool stays active, a one-shot draw tool included.
- **Cancel.** Escape, a window blur, a hidden tab and a tool switch (K-13) cancel; the nudge commits nothing: no press decided a selection (K-08, I6). Key-ups after a cancel find the tool in `idle` and do nothing.
- **Input.** The Keyboard Router sends the key events (§ Keyboard Router), the dispatcher the cancels. While nudging the tool is busy, so the dispatcher ignores a `down` until its `up` (K-12).

### Select (`select.ts`)

`selectTool` is the default tool (`'select'`, hotkey `V`, `mode: 'sticky'`). Its state is `{ s: 'idle'; hover?: string } | ClickMoveState | MarqueeState | ResizeState | NudgeState`; `idle` starts the marquee on `down(empty)`, a click or move on `down(shape)`, a resize on `down(handle)`, a nudge on an arrow `key-down`, sets or clears its hover on `hover` and `leave`, and stays on everything else. `capturesKey` is the nudge fragment's or the hold-G one's (§ Hold G). `dragThreshold` is 5 in `pressing-handle` and 3 elsewhere; `cursor` is the handle's resize cursor in the resize states and `default` elsewhere. `hoveredId` is the hover in `idle`, the pressed shape in `pressing-shape` and `null` elsewhere.

## Canvas Hover

Hover is not a gesture: no fragment, no draft, no freeze. The stored `hover` lives in `idle`; a pressed shape counts as hovered too.

```
idle ──hover(shape)─────────► idle { hover: id }    H-01
idle ──hover(empty, handle)─► idle                  H-02
idle ──leave────────────────► idle                  H-05
```

- An unchanged value returns the same state object, so a move across one shape stores and renders nothing. Every transition into `idle` from a busy state clears the hover (the fragments return a plain `{ s: 'idle' }`); the next `hover` sets it again. Busy states drop `hover` and `leave` (H-04). `pressing-shape` keeps the highlight on the pressed shape until the `up`, `drag-start` or `cancel` selects it, so its layer row goes from hovered to selected without a gap.
- `canvasHoverAtom` (`input/activeTool.ts`) asks the active tool for `hoveredId(state)`, so no code there names a tool or a state. Select returns the hover of `idle` and the pressed shape in `pressing-shape`. A drag tool returns `null`, so a draw tool shows no highlight (H-03).
- `effectiveHoveredShapeIdAtom` (`src/store/atoms/hover.ts`) merges the canvas hover with the layers-panel hover (`hoveredShapeIdAtom`, written by `LayerItem` on pointer enter and leave) and filters frozen, selected, hidden and locked shapes (H-02, H-04, H-06). `HoverHighlightOverlay` draws it on the canvas as an outline without handles; `LayerItem` reads it through `isShapeHoveredAtom(id)` and shows its hover style, without scrolling the row into view.
- No `ShapeRenderer` reads hover, so a hover change re-renders none of them (`ShapeRenderer.test.tsx`).

## Add a Tool

1. Define the state union with `s` as discriminant, one fragment per gesture, each in its own file (files stay under 300 lines).
2. Write `reduce` as a two-level ts-pattern match: outer `.exhaustive()` on the state, delegate busy states to their fragments. Return commits via `commit(command, payload)`; never touch the store.
3. Implement `gesture(state, read)` by composing the fragments' `xGestureOf` with an exhaustive `match`; idle and press states return `null`. The _Gesture Registry_ derives everything else from the _Active Gesture_, so the tool touches no registry, adapter or renderer file.
4. Add a `ToolDescriptor` to `TOOL_REGISTRY` (`src/features/toolbar/registry.tsx`) and extend `ToolId` (I8).
5. Test the reducer against a real Jotai store through `sendToolEvent` (helpers in `src/test/toolEvents.ts`), one test per edge, with the inventory row ID in the name. The contract tests in `toolContract.test.ts` pick the new tool up from `TOOL_REGISTRY` and check I4 to I6 with hand-written and `fast-check` sequences, the latter with arrow keys and `G` (as `g`, `G` and `©` with the code `KeyG`), each with Snap to Pixel Grid on and off.
