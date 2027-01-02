---
paths:
  - 'src/features/shortcuts/**'
  - 'src/features/canvas/**'
---

# Keyboard Shortcuts

Read @docs/tools.md § Keyboard Router before touching key handling.

## Non-negotiables

- **One keyboard router.** `useGlobalShortcuts`
  (`src/features/shortcuts/useGlobalShortcuts.ts`, on the allowlist in
  `eslint.config.js`) is the only `keydown`/`keyup` listener outside the
  overlay layer code (`src/components/primitives/overlay/`) and the vendored
  `src/components/ui/beui/`. It routes
  editable focus → `bypassEditable` bindings, then the active tool through
  `capturesKey`, then the registry bindings with the repeat filter. Never add
  another listener. Component-local `onKeyDown`/`onKeyUp` props are fine.
- **One-shot shortcuts are bindings** in a binding table (key, action, hint;
  `src/features/shortcuts/registry.ts`), with no listener of their own.
  `Shift+G` (toggle Snap to Pixel Grid) is one: `canvas.toggleSnapToPixelGrid`
  in `src/features/canvas/bindings.ts`, never in editable fields. During
  draw, move and resize the tool captures `G` (held: invert snapping), so
  `Shift+G` doesn't toggle there. `Shift+K` (show the Design Grid) is
  `canvas.toggleDesignGrid`, matched on `k` or `KeyK`, never in editable
  fields; no tool captures `K`, so it also toggles during a gesture.
  `.` (shrink or open both islands) is `islands.toggleAll` in
  `src/features/islands/bindings.ts`, never in editable fields.
- **Tools get the physical key code.** `KeyInput` carries `code`
  (`KeyboardEvent.code`) next to `key`; match a letter on either, as
  bindings do, since macOS's Option turns it into another character.
- **No held-key exception.** A held-key gesture (like Nudge) is a tool
  fragment that captures its keys through `capturesKey`; the router sends
  it `key-down` (repeats included) and, while busy, `key-up`. See
  @docs/tools.md § Nudge.
- **Escape is the dispatcher's ladder** (`runEscapeLadder` in
  `src/features/canvas/input/escapeLadder.ts`) with early return after the
  first matching rung (busy tool → active tool → selection). It is never
  offered to a tool as a key. `canvas.escape` only calls it and keeps no rung
  of its own. Never combine rungs in one press. See @docs/gestures.md
  § Cancellation & Escape Priority.
- **An open overlay keeps Escape from the ladder.** Closing an overlay must
  not deactivate the tool or clear the selection. The router asks
  `anyLayerOwnsEscape` (`primitives/overlay/layers.ts`) and never reads `defaultPrevented`.
  Only the tooltip (`passEscape`) closes and lets the ladder run as well. See
  @docs/gestures.md § Overlay Escape interception.
- **No `stopPropagation` to keep a key from the router.** The router ignores
  every key while a focus trap is open (`anyLayerTrapsKeys`) and the navigation keys
  of a focused `role="slider"` or `role="radio"` (`isNavigationInControl`).
