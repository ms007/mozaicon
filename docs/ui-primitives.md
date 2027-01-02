# UI Primitives

This document describes how beui primitives are vendored, wrapped, and consumed in Mozaicon. Read it before adding a new primitive or touching `src/components/ui/**` or `src/components/primitives/**`.

## Directory Layout

```
src/
  components/
    ui/
      beui/      # beui files, vendored by hand. Never written by the shadcn CLI.
        lib/     # beui's helper files (easing, springs, hooks).
    primitives/  # stable wrappers around ui/. The only layer app code imports from.
      overlay/   # our layer stack, useDismiss, useFocusTrap and the focus helpers.
    *.tsx        # app-level components (feature-agnostic, Mozaicon-specific).
  features/      # feature components may import from primitives/, never from ui/.
```

Each folder has one role:

- **`src/components/ui/beui/`** — vendor code from [beui](https://beui.dev), a registry of React source files (`docs/adr/0005-beui-replaces-radix.md`). Don't reformat it, and change it only as § Vendoring a beui file allows. ESLint relaxes two groups of rules here:
  - For all of `ui/`, `simple-import-sort/imports`, `simple-import-sort/exports`, `react-refresh/only-export-components`, `no-restricted-imports`, `@typescript-eslint/prefer-nullish-coalescing` and the `switch` ban are off (`no-restricted-syntax` keeps only its other selectors).
  - For `ui/beui/`, the file length limit and the key listener ban are off too, because the tooltip listens for keys itself. Eleven more rules that upstream code breaks are off: `array-type`, `no-confusing-void-expression`, `no-empty-function`, `no-empty-object-type`, `no-unnecessary-condition`, `no-unnecessary-type-assertion`, `restrict-template-expressions` and, from `react-hooks`, `exhaustive-deps`, `immutability`, `refs` and `set-state-in-effect`.
- **`src/components/primitives/`** — our stable seam. Every primitive the app uses has exactly one wrapper file here. This is what call-sites import.
- **`src/components/*.tsx`** (top level) and **`src/features/**`** — application code. Imports primitives by `@/components/primitives/<Name>`, never from `@/components/ui/\*`.

## Why a Wrapper Layer

When we vendor a beui file again, the new version replaces the old one. A customization inside the vendored file, such as a default variant or a tweaked class, would get lost. The wrapper keeps it in one place, so call-sites don't have to repeat it.

- Call-sites import a stable path (`@/components/primitives/Button`). They don't change when a beui file is updated.
- Our customizations live in the wrapper, not in vendor code.
- When beui's API changes, we adapt **one file per primitive**, not the whole codebase.

## The Golden Rule

> **App code imports primitives only from `@/components/primitives/*`.**

This is enforced by ESLint. `eslint.config.js` ships a `no-restricted-imports` rule that blocks `@/components/ui/*` globally and re-enables it only inside `src/components/primitives/**`:

```js
// eslint.config.js (excerpt)
'no-restricted-imports': ['error', {
  patterns: [{
    group: ['@/components/ui/*'],
    message:
      'Import primitives from @/components/primitives/* instead. ...',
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

## What is vendored and what is ours

A file stays in `ui/beui/` only if a vendored component needs it. Today those are `button-base` and `tooltip` with their helpers. A beui helper that we changed, or that only a fork still uses, is our code. It lives in `primitives/`, follows our lint rules and formatting, and is tested like a fork:

| Ours                                 | From beui's                   | Used by                                  |
| ------------------------------------ | ----------------------------- | ---------------------------------------- |
| `primitives/transitions.ts`          | `lib/ease.ts`                 | every primitive and the vendored files   |
| `primitives/overlay/layers.ts`       | `lib/layers.ts`               | the Keyboard Router, the two hooks below |
| `primitives/overlay/useDismiss.ts`   | `lib/hooks/use-dismiss.ts`    | `Popover`, the vendored tooltip          |
| `primitives/overlay/useFocusTrap.ts` | `lib/hooks/use-focus-trap.ts` | `AlertDialog`                            |
| `primitives/overlay/focusable.ts`    | `lib/focusable.ts`            | `Popover`, `useFocusTrap`                |
| `primitives/useSlider.ts`            | `lib/hooks/use-slider.ts`     | `Slider`                                 |

A vendored file imports these from `primitives/`, never a second copy from `ui/beui/lib/`. An update from beui doesn't reach them. When a registry entry brings a new version of one, compare it by hand and take over what we want.

App code outside `primitives/` may import `transitions.ts` and `overlay/layers.ts` directly.

## Vendoring a beui file

Don't run `shadcn add` for beui. The CLI would write beui's `lib/utils.ts` into `src/lib/` and replace ours.

1. **Read the registry entry.** `https://beui.dev/r/<slug>.json` lists every file of a component with its content. The beui MCP server in `.mcp.json` finds slugs and shows usage.
2. **Copy the component** to `src/components/ui/beui/<slug>.tsx`, and the helper files it imports to `src/components/ui/beui/lib/`. Keep beui's subfolders, such as `lib/hooks/`. If a helper is already there, compare it with the new version and keep one file for both components. Don't copy a helper from the table in § What is vendored and what is ours. Install an npm package from the entry's `dependencies` only if the copied code still imports it.
3. **Point `cn` at ours.** beui's `lib/utils.ts` holds only `cn`, and ours is the same function. Don't copy it. The import `@/lib/utils` already resolves to our file.
4. **Change only two things in the code.** Rewrite the import paths of the other helpers, to `primitives/` for the ones that are ours, and remove sound code along with its imports. Everything else stays as upstream wrote it, including the formatting, so that a later diff against beui shows only real changes.
   - A change we can't do without goes into a patch file next to the vendored file, as a diff against the file after this step. `tooltip.patch` is the only one: the tooltip opens its layer with `passEscape` and closes on Enter and Space, which upstream ignores. After an update run `git apply src/components/ui/beui/tooltip.patch`. `scripts/vendor-patches.test.ts` fails while a patch is not applied.
5. **Add a header** as the first line, with the slug and the date of the copy:
   ```ts
   // beui: collapsible, 2027-01-01
   ```
   A helper names the component it came with. A file with a patch says so in a second line that starts with `// Changed:`.
6. **Check the tokens.** beui's `theme.json` is not installed, because it sets `--ease-out` and `--success` to other values than ours. If a component needs a token we don't have, add that one to `src/index.css` and to `docs/design-tokens.md`.
7. **Write the wrapper** in `src/components/primitives/`, and import it from there at every call-site. Sizes and radii that differ from `docs/design-tokens.md` are corrected here, not in the vendored file.
8. **Test what the component promises.** No package guarantees focus and keyboard behaviour. An overlay needs tests for Escape, outside click and focus return.

Reduced motion needs no code in the wrapper for `animate`, `exit` and `layout` animations. `docs/design-tokens.md` § Motion names the exception.

## The Three Wrap Patterns

Pick the lightest pattern that solves the problem. Upgrade later if requirements grow.

### 1. Pass-through

Use when the component's default API is exactly what the app needs. The wrapper is a named re-export and nothing more.

No component is a pure pass-through at the moment. It would look like this:

```tsx
export { Accordion, AccordionContent } from '@/components/ui/beui/accordion'
```

Why named re-exports: `export *` breaks the react-refresh boundary because the bundler can't statically enumerate what's leaving the module. List exports explicitly.

### 2. Composition Wrapper

Use when you want to bake in a default className, a default variant, or props that are always forwarded the same way. Keep the underlying primitive's full prop surface intact.

Live example: [`src/components/primitives/Button.tsx`](../src/components/primitives/Button.tsx). It wraps beui's `button-base`, maps our variants (`default`, `primary`, `ghost`, `destructive`) and sizes onto it, and adds a focus ring and the `pressed` prop. It leaves out beui's `ripple` and `pressScale`, so every button gives the same press feedback. It has no `asChild`. `pressed` sets `aria-pressed`, and the pressed look reads that attribute.

[`src/components/primitives/Tooltip.tsx`](../src/components/primitives/Tooltip.tsx) is a smaller one. It re-exports `Tooltip` and `TooltipTrigger` and puts `TooltipContent` on our popover colours. A tooltip needs no provider: the delay of 120ms and the rule that a neighbour opens at once are built in. `TooltipTrigger asChild` sets only a `ref` and `aria-describedby` on its child, so the child keeps its own `data-state`.

Notes:

- `cn(defaults, className)` merges so callers can still override.
- `ref` is a **normal prop in React 19** — no `forwardRef`. Destructure it alongside other props and pass it through.
- Keep the underlying component's type surface: use `ComponentProps<typeof UIButton>` instead of redeclaring props by hand.

### 3. Fork

Use only when the component's behaviour has to change in a way that props can't express. A fork costs maintenance, because updates from beui no longer reach it. Prefer patterns 1 or 2 when feasible.

When forking, copy the beui file into `src/components/primitives/<Name>.tsx`, modify it there and don't keep the original in `ui/beui/`. The header is mandatory. It names the slug, the date of the copy in ISO format and what the fork changes, so that whoever updates beui knows to compare this file by hand.

There are four forks. The header of each file says what it changes and what it keeps from upstream.

- [`Collapsible.tsx`](../src/components/primitives/Collapsible.tsx) animates the real height, so an island follows its sections.
- [`Slider.tsx`](../src/components/primitives/Slider.tsx) reaches every step, where beui's `range-slider-inline` rests on ten stops. Its hook is `primitives/useSlider.ts`.
- [`Popover.tsx`](../src/components/primitives/Popover.tsx) opens on any side and stays inside the window. The owner holds `open` and sets it to false in `onDismiss(reason)`.
- [`AlertDialog.tsx`](../src/components/primitives/AlertDialog.tsx) is an `alertdialog` that only Cancel, the action and Escape close. Put `AlertDialogCancel` before `AlertDialogAction`, because the first control gets the focus.

The helpers in § What is vendored and what is ours are forks too. Their headers name the beui file they come from.

`Popover` and `AlertDialog` stay in the document for a moment while they close, hidden from assistive technology. A test should look for the role and not for a label.

### When no pattern fits

Three primitives are our own code, without a vendored file behind them.

- [`Input.tsx`](../src/components/primitives/Input.tsx) takes only the form of beui's `input`, which is 44px high and made for forms. Its look is described in `docs/design-tokens.md` § Text fields.
- [`ToggleGroup.tsx`](../src/components/primitives/ToggleGroup.tsx) exists because beui has no counterpart. `Segmented` and `ToolPalette` use it. `values` lists the items in the order they are rendered.
- [`Badge.tsx`](../src/components/primitives/Badge.tsx) is a small `span`. beui has no badge.

## CSS Tokens vs Wrappers

Two separate concerns with a clean boundary:

- **Design tokens** — colors, radii, shadows, spacing scales. Live in [`src/index.css`](../src/index.css) as CSS variables (`--primary`, `--radius`, …). Editing them retints the whole app uniformly, including the vendored beui components, because beui reads the same variables. No wrapper needed. The full DS ↔ role ↔ Tailwind mapping lives in [`docs/design-tokens.md`](./design-tokens.md).
- **Behavior / API** — default variants, forwarded refs, composition, extra props. Live in the wrapper under `src/components/primitives/`.

Rule of thumb: if the change is expressible as a CSS variable, put it in `src/index.css`. If it's expressible only in TSX (a different default `variant`, an always-on `size="icon"`, a new prop), put it in the wrapper.

## Testing

- **Pass-through wrappers** add no behavior of their own. A control needs no test. An overlay does, see step 8 of § Vendoring a beui file.
- **Composition wrappers** get a component test only for the behavior **they add**: the baked-in default, the merged className, the new prop. Don't re-test the full underlying primitive.
- **Forks** are tested as if they were original code — they're no longer vendor.

Follow `docs/testing.md` for the per-layer test conventions (RTL for component tests, co-located `*.test.tsx`).
