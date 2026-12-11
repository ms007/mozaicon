# Tools

How canvas input reaches a tool and how a tool turns it into commits. A **tool** is a reducer over an explicit state union: it receives normalised `CanvasEvent`s, returns its next state plus the commits to apply, and every canvas draft is derived from that state. The full design is spec #274 (Canvas Input Dispatcher & Tool State Machines); this doc grows with each slice of it.

**Status.** The contract, the transition applier, the draw fragment and the Canvas Input Dispatcher exist. The dispatcher drives the Rect tool (`createDragTool` builds its reducer) and the Select tool's marquee. Select is the default tool (`activeToolAtom === 'select'`); its click/move still runs on `useShapeInteraction` and its resize on `useResizeGesture`, and `owns()` keeps the two paths apart.

The invariants I1 to I11 are in `.claude/rules/canvas-input.md`.

## Event Model (`src/features/canvas/input/events.ts`)

```ts
type Hit =
  | { kind: 'empty' }
  | { kind: 'shape'; id: string }
  | { kind: 'handle'; position: HandlePosition }

type PointerInfo = { point: Vec2; screen: Vec2; mods: Modifiers; pointerId: number }
type KeyInput = { key: string; mods: Modifiers }
type CancelReason = 'escape' | 'pointercancel' | 'deactivate' | 'blur'

type CanvasEvent =
  | ({ type: 'down'; hit: Hit } & PointerInfo)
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
- `hover` only while no pointer is pressed, `leave` when the pointer leaves the canvas.
- A modifier change without pointer motion produces no event: Shift and Alt take effect on the next pointer frame.
- Escape never arrives as a key, only as `cancel('escape')`. Every cancel reason means the same thing: leave the busy state. The reason is for logs and tests.

## Canvas Input Dispatcher (`src/features/canvas/input/`)

`attachCanvasDispatcher` (`dispatcher.ts`), mounted by `useCanvasDispatcher` in the Artboard, is the entry for pointer input on the canvas. It turns DOM events into `CanvasEvent`s for the active tool and applies the returned transitions through `sendToTool` (`activeTool.ts`).

- **What is canvas.** A press counts only when `isCanvasTarget(target)` holds (`hitTest.ts`): the target is the Artboard `div` itself (the padding ring) or lies inside the `<svg>`. Any other press inside the Artboard is chrome: no capture, no event, no stop (G-07). See [`canvas-chrome.md`](./canvas-chrome.md).
- **Pointer.** `pointerdown`, `pointermove`, `pointerup` and `pointercancel` are listened for in the capture phase on the Artboard. A press takes pointer capture on the Artboard and tracks one `pointerId` and the primary button; other pointers are ignored until it ends (R-12, G-06).
- **Hit-test.** At the `down`, `target.closest('[data-hit]')`: `data-hit="shape"` + `data-id` on each shape's `<g>` (`ShapeRenderer`), `data-hit="handle"` + `data-handle-hit` on the handle hit area (`ResizeHandles`), nothing means `empty`. Paint order gives the priority handle > shape > empty.
- **Threshold.** After the `down` transition the dispatcher reads `dragThreshold(state)` and sends `drag-start` once the pointer is that far (screen px, Euclidean) from the `down`. A release past it before any frame sends `drag-start` at the release point, then `up`. `up.wasDrag` tells click from drag.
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
- **Cursor.** `canvasCursorAtom` is `cursor(state)` of the active tool, set inline on the Artboard (G-04). `default` for Select (S-37).
- **One-shot.** `sendToTool` passes `oneShot` from the `ToolDescriptor`; when the applier reports `completed` (the active icon changed), it calls `switchTool(store, 'select')` (R-07, R-08).

### Ownership seam (`owns`)

While Select's gestures still run on the old hooks, `owns(toolId, hit)` decides which path takes a press: Rect owns every hit, Select owns `empty` (its marquee). For an owned press on a shape or a handle the dispatcher calls `stopPropagation()` in the capture phase, so no React handler of a shape or a handle sees it (R-14: a press on a shape draws). An owned press on empty canvas is not stopped: no old handler lies on its path, and document listeners such as the color picker's dismiss must still see it (S-08). An unowned press (Select on a shape or a handle) passes through untouched. Each Select slice widens the predicate; the resize slice deletes it together with the stop.

### Switching tools

`switchTool(store, id)` (`activeTool.ts`) sends `cancel('deactivate')` to a busy tool, then writes the active tool. `activeToolAtom` (`ToolId`, default `'select'`) is a read-only view; its writable atom is private to `activeTool.ts`, so the module's exports enforce I10. The toolbar (one button per `TOOL_REGISTRY` entry), the tool hotkeys (`V`, `R`), one-shot and the Escape ladder call only `switchTool`.

### Escape Ladder

The ladder belongs to the dispatcher: `runEscapeLadder(store)` (`input/escapeLadder.ts`). `canvas.escape` stays in the binding table (`canvas/bindings.ts`) for its hint and only calls the ladder; it keeps no rung of its own. The first matching rung runs and the press ends there:

1. **Rung 1.** The active tool is busy (`cancelActiveTool(store, 'escape')`): it gets `cancel('escape')`, nothing else runs. A press below the threshold included: a Rect press ends and the tool stays active (R-09), a Select press on empty canvas ends and the selection stays (S-07, K-01).
2. **Interim rung** (spec §5.11). A draft written by an old hook (Select's move and resize hooks, Nudge) is live → `cancelGesturesAtom`, plus the move's pending selection as one selection step. It goes, with `cancelGesturesAtom`, once the keyboard router drives nudge.
3. **Rung 2.** A tool other than Select is active → `switchTool(store, 'select')`, the selection stays (K-02).
4. **Rung 3.** The selection is not empty → `clearSelectionCommand`, one entry (K-03).

## Tool Contract (`src/features/toolbar/tools/types.ts`)

```ts
type Read = <V>(atom: Atom<V>) => V
type Transition<S> = { state: S; commits: readonly Commit[] }

interface Tool<S extends { s: string }> {
  id: ToolId
  initial: S
  reduce(state: S, ev: CanvasEvent, read: Read): Transition<S>
  isBusy(state: S): boolean // true in every state but idle, presses included
  capturesKey(state: S, input: KeyInput): boolean
  dragThreshold(state: S): number // screen px
  cursor(state: S): string // the complete canvas cursor
}

commit(command, payload) // typed pairing of a command atom and its payload
to(state, ...commits) // move to another state
stay(state, ...commits) // keep the state object; nothing is stored
```

- `reduce` returns data. A commit is the only effect: no `ctx`, no `setDraft`, no store writes, no DOM, no module variables (I3).
- `read` is `store.get`, and every read sees the store as it was before the transition.
- A tool reads the store for a gesture only at the transition that starts its draft and at the gesture's end. Press states hold pointer input only (I11), so a command that runs during a press (a field's blur commit, Delete) is neither frozen nor overwritten by a stale snapshot.
- Reducers match in two levels with ts-pattern (I7): the outer `match(state)` covers every `s` and ends in `.exhaustive()`; the inner `match(ev)` may end in `.otherwise(() => stay(state))`. No tuple match on `[state, ev]` with a catch-all.
- A tool does not know whether it is one-shot. Its `ToolDescriptor` in `TOOL_REGISTRY` carries `mode`, and the applier acts on it.

## Tool State and the Transition Applier (`src/features/canvas/input/applyTransition.ts`)

Each tool owns one typed state atom, created lazily per tool object: `toolStateAtom(tool)` returns it read-only. Only this module writes it (I10), so keep the tool object as created (spreading it creates a different key).

- `applyTransition(store, tool, transition, { oneShot })` writes the state **first**, then applies the commits **in list order**, then runs the **one-shot compare**: it returns `{ completed: true }` when `oneShot` is set and `activeIconAtom` holds a different reference than before the transition. Writing the state first means a transition into `idle` has already cleared its derived draft, and with it the command freeze, before its own commit runs. A `stay` with the same object stores nothing.
- `sendToolEvent(store, tool, ev, options)` reduces from the stored state with `read = store.get` and applies the result.

The one-shot compare is the predicate `createCommand` already computes, lifted to a transition: a no-op, frozen or redo-protected commit keeps the reference, so a one-shot tool stays active (R-08). The dispatcher acts on `completed` by switching to Select.

## Derived Drafts

Every draft of a tool is a derived atom over its state and returns `null` outside the states of its fragment, so a tool back in `idle` leaves no draft behind (I4, by construction). The draft is registered read-only in the gesture registry, which decides display precedence and the command freeze over it ([`gestures.md`](./gestures.md)). The freeze follows the drafts, not `isBusy`: a press is busy but not frozen.

## Gesture Fragments

A fragment is one gesture's states, transitions, derived draft and cancel rule, in its own file. A tool composes fragments: its outer `match(state)` handles `idle` and delegates every other state to the fragment that owns it.

### Draw (`drawFragment.ts`, built into every drag tool by `createDragTool`)

```ts
type DrawState =
  | { s: 'idle' }
  | { s: 'pressing'; origin: PointerInfo }
  | { s: 'drawing'; origin: PointerInfo; current: PointerInfo }
```

```
idle     ──down (any hit)──► pressing                          R-14
pressing ──drag-start──────► drawing                           R-02
pressing ──up──────────────► idle + addShape(click fallback)   R-05
drawing  ──drag────────────► drawing                           R-02..R-04
drawing  ──up──────────────► idle + addShape(geometryFromDrag) R-06
pressing, drawing ──cancel─► idle, no commit                   R-09..R-11
anything else ─────────────► stay                              H-03, R-12
```

- Threshold `DRAG_THRESHOLD_PX` (3), cursor `crosshair`, no captured keys yet.
- The draft (`tool.draftAtom`) is `buildShape(geometryFromDrag(origin, current, current.mods), styleDefaults)` with `DRAFT_SHAPE_ID`, only in `drawing`. `geometryEquals` keeps the same draft object while the geometry does not change. It is registered as the `drawTool` adapter and freezes commands.
- The commit reads `styleDefaultsAtom` at the `up` and leaves the `id` to `addShapeCommand`, which also selects the new shape.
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
- The draft is `marqueeDraftAtom` (`src/store/atoms/gestures/marquee.ts`), `marqueeDraftOf(state)` over Select's state atom: non-null only in `marquee`, so no rectangle shows below the threshold. `marqueeSelection` computes the hit set for the preview and the commit alike. The adapter does not freeze commands (`blocksCommands: false`), so a field's blur commit during a marquee goes through (S-08).

### Select (`select.ts`)

`selectTool` is the default tool (`'select'`, hotkey `V`, `mode: 'sticky'`, cursor `default`). Its state is `{ s: 'idle' } | MarqueeState`; `idle` starts the marquee on `down(empty)` and stays on everything else. Presses on a shape or a handle never reach it while `owns()` sends them to the old hooks; the click-and-move and resize slices add their fragments and widen `owns()`.

## Add a Tool

1. Define the state union with `s` as discriminant, one fragment per gesture, each in its own file (files stay under 300 lines).
2. Write `reduce` as a two-level ts-pattern match: outer `.exhaustive()` on the state, delegate busy states to their fragments. Return commits via `commit(command, payload)`; never touch the store.
3. Derive every draft from `toolStateAtom(tool)` and register it read-only in `src/store/atoms/gestures/registry.ts`.
4. Add a `ToolDescriptor` to `TOOL_REGISTRY` (`src/features/toolbar/registry.tsx`) and extend `ToolId` (I8).
5. Test the reducer against a real Jotai store through `sendToolEvent` (helpers in `src/test/toolEvents.ts`), one test per edge, with the inventory row ID in the name. The contract tests in `toolContract.test.ts` pick the new tool up from `TOOL_REGISTRY` and check I4 to I6 with hand-written and `fast-check` sequences.
