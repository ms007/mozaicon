---
paths:
  - 'src/components/ui/**'
  - 'src/components/primitives/**'
---

# UI Primitives

Read @docs/ui-primitives.md before adding or modifying primitives. It covers the
vendoring model for beui, the wrapper seam, and the three wrap patterns (re-export,
composition, fork) in full.

## Quick rules

- **`src/components/ui/beui/*` is vendored by hand.** Never run `shadcn add` for
  beui: it would replace our `src/lib/utils.ts`. Change only import paths and
  sound code, and name the slug and the date in the first line. Any other
  change goes into a `.patch` file next to the vendored file, which
  `scripts/vendor-patches.test.ts` checks.
- **A beui helper we changed, or that only a fork uses, is our code** in
  `primitives/` (`transitions.ts`, `useSlider.ts`, `overlay/`). Don't vendor a
  second copy into `ui/beui/lib/`.
- **Key listeners are allowed only in `primitives/overlay/`, the beui folder**
  and the Keyboard Router. A primitive may not add one.
- **App code never imports from `@/components/ui/*`.** Always import from
  `@/components/primitives/<Name>`. ESLint's `no-restricted-imports` enforces
  this outside `src/components/primitives/**`.
- **Every primitive needs a wrapper file** in `src/components/primitives/`,
  even if it starts as a named-re-export pass-through. Upgrade to composition
  or fork only when a real need appears — see the doc for the decision tree.

## Adding a primitive

Follow "Vendoring a beui file" in the doc. If beui has no counterpart, write the
component in `src/components/primitives/` in the same style.
