---
paths:
  - 'src/components/ui/**'
  - 'src/components/primitives/**'
---

# UI Primitives

Read @docs/ui-primitives.md before adding or modifying primitives. It covers the
vendoring model for shadcn and beui, the wrapper seam, and the three wrap patterns (re-export,
composition, fork) in full.

## Quick rules

- **`src/components/ui/*` is vendored shadcn output.** Don't hand-edit. Re-run
  `pnpm dlx shadcn@latest add <name>` to regenerate.
- **`src/components/ui/beui/*` is vendored by hand.** Never run `shadcn add` for
  beui: it would replace our `src/lib/utils.ts`. Change only import paths and
  sound code, and name the slug and the date in the first line. Four files
  differ from upstream: the springs in `lib/ease.ts` stay within 250ms,
  `lib/layers.ts` has our `anyLayerOwnsEscape`, and our `passEscape` runs
  through `lib/layers.ts`, `lib/hooks/use-dismiss.ts` and `tooltip.tsx`,
  which also closes on Enter and Space.
- **Key listeners are allowed only in the beui folder** and in the Keyboard
  Router. A wrapper in `primitives/` may not add one.
- **App code never imports from `@/components/ui/*`.** Always import from
  `@/components/primitives/<Name>`. ESLint's `no-restricted-imports` enforces
  this outside `src/components/primitives/**`.
- **Every primitive needs a wrapper file** in `src/components/primitives/`,
  even if it starts as a named-re-export pass-through. Upgrade to composition
  or fork only when a real need appears — see the doc for the decision tree.

## Adding a new shadcn primitive

1. `pnpm dlx shadcn@latest add <name>` (writes to `src/components/ui/`)
2. Create `src/components/primitives/<Name>.tsx`
3. Update call-sites to import from `@/components/primitives/<Name>`
4. `pnpm check`

For a beui component follow "Vendoring a beui file" in the doc.
