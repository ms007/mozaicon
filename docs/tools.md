# Tools

How canvas input reaches a tool and how a tool turns it into commits. A **tool** is a reducer over an explicit state union: it receives normalised `CanvasEvent`s, returns its next state plus the commits to apply, and every canvas draft is derived from that state. The full design is spec #274 (Canvas Input Dispatcher & Tool State Machines); this doc grows with each slice of it.

**Status.** The contract, the transition applier and the draw fragment exist (`createDragTool` builds the Rect reducer). The app still runs on the old path: `useToolPointerBridge` drives the closure version `createClosureDragTool` (`closureDragTool.ts`) through `DrawTool`/`ToolCtx` (see [`shapes.md`](./shapes.md) § Drawing Tools). The Canvas Input Dispatcher, which will feed the reducers from the DOM, lands with the next slice and deletes the closure version.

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

The one-shot compare is the predicate `createCommand` already computes, lifted to a transition: a no-op, frozen or redo-protected commit keeps the reference, so a one-shot tool stays active (R-08). Until the dispatcher lands nobody acts on `completed`.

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

## Add a Tool

1. Define the state union with `s` as discriminant, one fragment per gesture, each in its own file (files stay under 300 lines).
2. Write `reduce` as a two-level ts-pattern match: outer `.exhaustive()` on the state, delegate busy states to their fragments. Return commits via `commit(command, payload)`; never touch the store.
3. Derive every draft from `toolStateAtom(tool)` and register it read-only in `src/store/atoms/gestures/registry.ts`.
4. Add a `ToolDescriptor` to `TOOL_REGISTRY` (`src/features/toolbar/registry.tsx`) and extend `ToolId` (I8).
5. Test the reducer against a real Jotai store through `sendToolEvent` (helpers in `src/test/toolEvents.ts`), one test per edge, with the inventory row ID in the name. The contract tests in `toolContract.test.ts` pick the new tool up from `TOOL_REGISTRY` and check I4 to I6 with hand-written and `fast-check` sequences.
