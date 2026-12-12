# The store does not depend on features

## Context

After the Canvas Input Dispatcher (#274) every gesture draft derived from tool state, but the _Gesture Registry_ still read those drafts through adapters that imported tool objects, fragments and `toolStateAtom` from `src/features/`. The tools in turn import commands, which import `createCommand`, which imports the registry. The ring forced workarounds: adapters that touched a tool only inside a read function, an adapter list built lazily on first read, a local `SELECT_IDLE` in `select.ts` because an imported constant "may still be undefined here". Whether a binding was initialised depended on which module an entry point imported first, and the app, each test file and Storybook enter at different places.

## Decision

- **The store does not import features:** `src/store/**` imports nothing from `@/features/*`. Features depend on the store, never the reverse.
- **The active tool registers its view.** `registerToolView(view)` in `src/store/atoms/gestures/activeGesture.ts` takes an atom of `{ gesture, hover }`. The implementation, `toolViewAtom` in `src/features/canvas/input/toolView.ts`, reads the active tool, its state, `gesture(state, read)` and its idle hover. The app (`src/main.tsx`), the Vitest setup (`src/test-setup.ts`) and the Storybook preview (`.storybook/preview.ts`) register it once.
- **A read before registration throws**, with a message that names `registerToolView`. A silent `null` gesture would disable the command freeze.
- Every gesture fragment describes its case of the _Active Gesture_ as data, so the registry derives everything from the gesture and the _Paint Preview Draft_ without knowing any tool.
- An ESLint `no-restricted-imports` rule for `src/store/**` rejects `@/features/*`.

## Considered options

- **One lazy read of the active tool inside the store.** Rejected: the import ring stays, and initialisation stays order-dependent; it only hides the ring behind one more function call.

## Consequences

- An ESLint `no-restricted-imports` rule enforces the direction, so a store import from features fails `pnpm check` instead of waiting for review.
- Store tests reach tools only through `src/test/` helpers and fixtures, which activate the tool with `switchTool` before seeding it.
- A new tool or gesture fragment touches no store file; a new gesture kind is added to `ActiveGesture` and the type checker lists every registry view that must decide it.
