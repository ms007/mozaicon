---
paths:
  - 'src/features/shortcuts/**'
  - 'src/features/canvas/**'
---

# Keyboard Shortcuts

## Non-negotiables

- **One-shot shortcuts go through the registry**
  (`src/features/shortcuts/registry.ts`). Don't add a `keydown` listener
  for them.
- **A held-key Gesture (like Nudge) owns its `keydown`/`keyup` listener**,
  and its file must be on the allowlist in `eslint.config.js`. ESLint
  rejects the listener anywhere else. Component-local `onKeyDown`/`onKeyUp`
  props are fine. See @docs/gestures.md § Nudge.
- **Escape is a priority ladder** with early return after the first matching
  tier (busy tool → old-hook gesture draft → active tool → selection). Never combine tiers in
  one press. See @docs/gestures.md § Cancellation & Escape Priority.
- **Overlay primitives intercept Escape locally** (e.g. the Color Picker
  popover) and must `stopPropagation()` so the `window`-level ladder is never
  reached — closing an overlay must not deactivate the tool or clear the
  selection. See @docs/gestures.md § Overlay Escape interception.
