# UI Primitives

This document describes how shadcn/ui and beui primitives are vendored, wrapped, and consumed in Mozaicon. Read it before adding a new primitive or touching `src/components/ui/**` or `src/components/primitives/**`.

## Directory Layout

```
src/
  components/
    ui/          # shadcn-generated output (vendored). Overwritten on regeneration.
      beui/      # beui files, vendored by hand. Never written by the shadcn CLI.
        lib/     # beui's helper files (easing, springs, hooks).
    primitives/  # stable wrappers around ui/. The only layer app code imports from.
    *.tsx        # app-level components (feature-agnostic, Mozaicon-specific).
  features/      # feature components may import from primitives/, never from ui/.
```

Each folder has one role:

- **`src/components/ui/`** — vendor code. Populated by `pnpm dlx shadcn@latest add <name>`. Treated like `node_modules`: don't hand-edit, don't reformat, don't lint for react-refresh boundaries. `eslint.config.js` disables `simple-import-sort/imports`, `simple-import-sort/exports`, `react-refresh/only-export-components`, `no-restricted-imports`, `@typescript-eslint/prefer-nullish-coalescing` and the `switch` ban (`no-restricted-syntax` keeps only its other selectors) here so regenerated files stay byte-identical to shadcn output.
- **`src/components/ui/beui/`** — vendor code from [beui](https://beui.dev), which replaces Radix step by step (`docs/adr/0005-beui-replaces-radix.md`). The `ui/` exemptions apply here too. ESLint also lifts the file length limit and the key listener ban, because beui overlays listen for Escape themselves. Eleven more rules that upstream code breaks are off: `array-type`, `no-confusing-void-expression`, `no-empty-function`, `no-empty-object-type`, `no-unnecessary-condition`, `no-unnecessary-type-assertion`, `restrict-template-expressions` and, from `react-hooks`, `exhaustive-deps`, `immutability`, `refs` and `set-state-in-effect`.
- **`src/components/primitives/`** — our stable seam. Every shadcn or beui primitive the app uses has exactly one wrapper file here. This is what call-sites import.
- **`src/components/*.tsx`** (top level) and **`src/features/**`** — application code. Imports primitives by `@/components/primitives/<Name>`, never from `@/components/ui/\*`.

## Why a Wrapper Layer

`shadcn add --overwrite` regenerates files in `components/ui/` verbatim. Without the primitives seam, every customization — a default variant, a tweaked class, a forwarded ref — would either live inside vendor code (lost on the next regen) or force every call-site to re-thread the same props.

The `primitives/` layer localises that blast radius:

- Call-sites import a stable path (`@/components/primitives/Button`). They never change when shadcn is updated.
- Our customizations live in the wrapper, not in vendor code. `--overwrite` is safe to run.
- When shadcn's API genuinely changes, reconciliation happens in **one file per primitive**, not across the whole codebase.

## The Golden Rule

> **App code imports shadcn primitives only from `@/components/primitives/*`.**

This is enforced by ESLint. `eslint.config.js` ships a `no-restricted-imports` rule that blocks `@/components/ui/*` globally and re-enables it only inside `src/components/primitives/**`:

```js
// eslint.config.js (excerpt)
'no-restricted-imports': ['error', {
  patterns: [{
    group: ['@/components/ui/*'],
    message:
      'Import shadcn primitives from @/components/primitives/* instead. ...',
  }],
}],
```

A separate override in the same config opens the door back up for the primitives layer itself:

```js
{
  files: ['src/components/primitives/**/*.{ts,tsx}'],
  rules: { 'no-restricted-imports': 'off', 'react-refresh/only-export-components': 'off' },
}
```

If you ever need to bypass this, stop: the right move is almost always a new wrapper, not a one-off import.

## Adding a shadcn Primitive

1. **Install via the CLI.** From the repo root:
   ```bash
   pnpm dlx shadcn@latest add <name>
   ```
   This writes to `src/components/ui/<name>.tsx` per `components.json` (`aliases.ui = "@/components/ui"`). Let it overwrite; don't hand-edit the result.
2. **Create the wrapper.** Add `src/components/primitives/<Name>.tsx`. Start with the pass-through pattern (below) and upgrade only when there's a concrete reason.
3. **Import from the wrapper.** At every call-site in the app, import from `@/components/primitives/<Name>` — never from `@/components/ui/<name>`. ESLint will flag violations.
4. **Run `pnpm check`.** It runs `tsc`, ESLint, Prettier, and Vitest. This is the gate for "does this pass CI".

## Vendoring a beui file

Don't run `shadcn add` for beui. The CLI would write beui's `lib/utils.ts` into `src/lib/` and replace ours.

1. **Read the registry entry.** `https://beui.dev/r/<slug>.json` lists every file of a component with its content. The beui MCP server in `.mcp.json` finds slugs and shows usage.
2. **Copy the component** to `src/components/ui/beui/<slug>.tsx`, and the helper files it imports to `src/components/ui/beui/lib/`. Keep beui's subfolders, such as `lib/hooks/`. If a helper is already there, compare it with the new version and keep one file for both components. Install an npm package from the entry's `dependencies` only if the copied code still imports it.
3. **Point `cn` at ours.** beui's `lib/utils.ts` holds only `cn`, and ours is the same function. Don't copy it. The import `@/lib/utils` already resolves to our file.
4. **Change only two things in the code.** Rewrite the import paths of the other helpers, and remove sound code along with its imports. Everything else stays as upstream wrote it, including the formatting, so that a later diff against beui shows only real changes. There are three exceptions. The first is `lib/ease.ts`: `SPRING_PANEL`, `SPRING_LAYOUT`, `SPRING_GLIDE` and `SPRING_MORPH` are faster than upstream to stay within our 250ms limit. Keep our values when you vendor the file again. `lib/ease.test.ts` fails if a spring takes longer. The second is `lib/layers.ts`: we added `anyLayerOwnsEscape`, which the Keyboard Router calls through `src/components/primitives/layers.ts`. The third is the tooltip. `passEscape`, an option we added to `lib/layers.ts` and `lib/hooks/use-dismiss.ts` and set in `tooltip.tsx`, closes it on Escape and leaves the key to everything else (`docs/gestures.md` § Overlay Escape interception). `tooltip.tsx` also closes on Enter and Space, which upstream ignores. Keep these changes when you vendor the files again.
5. **Add a header** as the first line, with the slug and the date of the copy:
   ```ts
   // beui: collapsible, 2027-01-01
   ```
   A helper names the component it came with.
6. **Check the tokens.** beui's `theme.json` is not installed, because it sets `--ease-out` and `--success` to other values than ours. If a component needs a token we don't have, add that one to `src/index.css` and to `docs/design-tokens.md`.
7. **Write the wrapper** in `src/components/primitives/`, as for a shadcn primitive. Sizes and radii that differ from `docs/design-tokens.md` are corrected here, not in the vendored file.
8. **Test what the component promises.** Radix no longer guarantees focus and keyboard behaviour. An overlay needs tests for Escape, outside click and focus return.

Reduced motion needs no code in the wrapper for `animate`, `exit` and `layout` animations. `docs/design-tokens.md` § Motion names the exception.

## The Three Wrap Patterns

Pick the lightest pattern that solves the problem. Upgrade later if requirements grow.

### 1. Pass-through

Use when the shadcn component's default API is exactly what the app needs. The wrapper is a named re-export — nothing more.

No wrapper is a pure pass-through at the moment. It would look like this:

```tsx
export { Accordion, AccordionContent } from '@/components/ui/accordion'
```

Why named re-exports: `export *` breaks the react-refresh boundary because the bundler can't statically enumerate what's leaving the module. List exports explicitly.

### 2. Composition Wrapper

Use when you want to bake in a default className, a default variant, or props that are always forwarded the same way. Keep the underlying primitive's full prop surface intact.

Live example: [`src/components/primitives/Button.tsx`](../src/components/primitives/Button.tsx). It wraps beui's `button-base`, maps our variants (`default`, `primary`, `ghost`, `destructive`) and sizes onto it, and adds a focus ring and the `pressed` prop. It leaves out beui's `ripple` and `pressScale`, so every button gives the same press feedback. `pressed` sets `aria-pressed`, and the pressed look reads that attribute.

[`src/components/primitives/Tooltip.tsx`](../src/components/primitives/Tooltip.tsx) is a smaller one. It re-exports `Tooltip` and `TooltipTrigger` and puts `TooltipContent` on our popover colours. A tooltip needs no provider: the delay of 120ms and the rule that a neighbour opens at once are built in. `TooltipTrigger asChild` sets only a `ref` and `aria-describedby` on its child, so the child keeps its own `data-state`.

`Button` has no `asChild`.

Notes:

- `cn(defaults, className)` merges so callers can still override.
- `ref` is a **normal prop in React 19** — no `forwardRef`. Destructure it alongside other props and pass it through.
- Keep the underlying component's type surface: use `ComponentProps<typeof UIButton>` instead of redeclaring props by hand.

### 3. Fork

Use only when the vendor component needs structural changes that can't be expressed via props — e.g. a different primitive under the hood, or removing built-in behavior. Forks are a maintenance burden: shadcn updates no longer reach them. Prefer patterns 1 or 2 when feasible.

When forking, copy the shadcn file into `src/components/primitives/<Name>.tsx`, modify it there, and add a mandatory header:

```tsx
// FORKED from @/components/ui/<name> at shadcn <date>.
```

The date is the day of the fork, ISO format (e.g. `2026-04-23`). The header is a tripwire: whoever next updates shadcn sees it and knows this file needs manual reconciliation rather than a blind regen.

Live example: [`src/components/primitives/Badge.tsx`](../src/components/primitives/Badge.tsx). The header is at the top of the file, and the fork reduces shadcn's variants to `default`, `primary` and `outline`.

A beui component can be forked too, when its behaviour has to change. [`src/components/primitives/Collapsible.tsx`](../src/components/primitives/Collapsible.tsx) is the example. Its header names the beui slug and the date, and the original is not kept in `ui/beui/`.

[`src/components/primitives/Slider.tsx`](../src/components/primitives/Slider.tsx) is the second one. beui's `range-slider-inline` can only rest on ten stops, and our slider has to reach every step. The fork still takes its ARIA attributes, focus ring and plain keys from the vendored `use-slider` hook in `ui/beui/lib/hooks/`.

[`src/components/primitives/Popover.tsx`](../src/components/primitives/Popover.tsx) is the third one. beui's `popover` opens only above or below its trigger, can leave the window, keeps every closed panel in the document, and draws a liquid neck that would cover the island between the swatch and the panel. The fork opens on any side, stays 8px inside the window and grows out of the trigger. It still closes through the vendored `useDismiss`, and Tab stays inside the panel. The owner holds `open` and sets it to false in `onDismiss(reason)`, which runs for Escape, for a press outside and when the focus moves outside. Anything in `anchorRef` counts as inside. On a press outside the focused field loses the focus first, so it commits its text before `onDismiss` runs. While the panel closes it stays in the document for a moment, hidden from assistive technology, so a test should look for the `dialog` role and not for a label.

[`src/components/primitives/AlertDialog.tsx`](../src/components/primitives/AlertDialog.tsx) is the fourth one. beui's `center-morph-modal` has `role="dialog"`, closes on a press on its backdrop and unfolds in 430ms. The fork is an `alertdialog`, named by `AlertDialogTitle` and described by `AlertDialogDescription`, so it needs both. Only Cancel, the action and Escape close it. It unfolds from its centre in 250ms. The vendored `useFocusTrap` keeps Tab inside, returns the focus on close and puts it on the first control on open. Put `AlertDialogCancel` before `AlertDialogAction`, so that Enter by reflex cancels. The fork has no close button, so it doesn't use beui's tooltip. Like the popover, it stays in the document for a moment while it closes.

### When no pattern fits

[`src/components/primitives/Input.tsx`](../src/components/primitives/Input.tsx) wraps and forks nothing. beui's `input` is 44px high and made for forms, so we take only its form and write the code ourselves. Its look is described in `docs/design-tokens.md` § Text fields.

[`src/components/primitives/ToggleGroup.tsx`](../src/components/primitives/ToggleGroup.tsx) is our own too, because beui has no counterpart. `Segmented` and `ToolPalette` use it. It keeps the roles and keys of the Radix group it replaced: a `group` of `radio` items with one tab stop, where the arrows, Home, End, PageUp and PageDown move the focus and Space or Enter activates. A click on the active item changes nothing. `values` lists the items in the order they are rendered. The group needs it for the tab stop and for the position of the marker. All items have the same width, so the marker needs no measuring.

## CSS Tokens vs Wrappers

Two separate concerns with a clean boundary:

- **Design tokens** — colors, radii, shadows, spacing scales. Live in [`src/index.css`](../src/index.css) as CSS variables (`--primary`, `--radius`, …). Editing them retints the whole app uniformly, including the vendored `ui/` components, because shadcn reads the same variables. No wrapper needed. The full DS ↔ shadcn ↔ Tailwind mapping lives in [`docs/design-tokens.md`](./design-tokens.md).
- **Behavior / API** — default variants, forwarded refs, composition, extra props. Live in the wrapper under `src/components/primitives/`.

Rule of thumb: if the change is expressible as a CSS variable, put it in `src/index.css`. If it's expressible only in TSX (a different default `variant`, an always-on `size="icon"`, a new prop), put it in the wrapper.

## Testing

- **Pass-through wrappers of a shadcn primitive need no tests.** They add no behavior — testing them would just reassert what shadcn already guarantees. Tests live at the call-site or in the underlying `ui/` component (which we don't test either, as vendor code).
- **Composition wrappers** get a component test only for the behavior **they add**: the baked-in default, the merged className, the new prop. Don't re-test the full underlying primitive.
- **Forks** are tested as if they were original code — they're no longer vendor.

Follow `docs/testing.md` for the per-layer test conventions (RTL for component tests, co-located `*.test.tsx`).
