# Design Tokens

Single source of truth for the DS ↔ role ↔ Tailwind mapping. If you're wiring a
new component, picking a class, or adjusting a token, this page is the
authoritative reference.

Token storage lives in [`src/index.css`](../src/index.css): OKLCH CSS variables
on `:root` / `.dark`, remapped onto Tailwind utilities through a `@theme inline`
block. Behavior / API lives in [`docs/ui-primitives.md`](./ui-primitives.md).
The two docs never contradict — if they seem to, this one wins and the other
gets fixed.

## Theme Mechanics

- **Selector:** `.dark` class on an ancestor (enabled via
  `@custom-variant dark (&:is(.dark *))`). **Not** `[data-theme="dark"]`.
- **Palettes:** `:root` carries the light palette; `.dark` only carries
  overrides. Both set `color-scheme`, so native scrollbars and form controls
  follow.
- **Choice:** the theme switch in the top bar (`src/components/ThemeSwitch.tsx`)
  offers Light, Dark and System. System is the default. The choice is
  `themeAtom`, see [`state.md`](./state.md) § Theme.
- **Toggling:** `followTheme` (`src/store/followTheme.ts`) sets or removes
  `dark` on `<html>` while the app runs. Under System it follows the operating
  system while the app is open. Storybook sets the class from its own toolbar.
- **First paint:** an inline script in `index.html` sets the class before the
  app loads, so the page never shows the wrong theme. It repeats the rule of
  `followTheme`, and `src/store/followTheme.test.ts` checks that both agree.
- **Page background:** differs per theme, see
  [`canvas-chrome.md`](./canvas-chrome.md) § Surface Hierarchy.
- **Storage format:** OKLCH. Hex values in the comments are the DS source
  colors; OKLCH is the runtime format. Alpha-composited tokens (notably
  `--primary-muted`) are approximate round-trips from the DS hex/rgba source.

## Color Tokens

Each row: DS name → CSS variable → role → Tailwind utility → light
OKLCH → dark OKLCH. Copy-paste OKLCH values from this table; they match
`src/index.css` verbatim, and `src/designTokens.test.ts` checks it.

### Surfaces & Text

| DS name            | CSS var                | Role                 | Tailwind utility            | Light OKLCH                | Dark OKLCH                 |
| ------------------ | ---------------------- | -------------------- | --------------------------- | -------------------------- | -------------------------- |
| `--bg-base`        | `--background`         | `background`         | `bg-background`             | `oklch(0.971 0.003 286.4)` | `oklch(0.141 0.004 285.8)` |
| `--text-primary`   | `--foreground`         | `foreground`         | `text-foreground`           | `oklch(0.181 0.014 284.9)` | `oklch(0.944 0.005 286.3)` |
| `--bg-surface`     | `--card`               | `card`               | `bg-card`                   | `oklch(1 0 0)`             | `oklch(0.179 0.004 286)`   |
| —                  | `--card-foreground`    | `card-foreground`    | `text-card-foreground`      | `oklch(0.181 0.014 284.9)` | `oklch(0.944 0.005 286.3)` |
| —                  | `--popover`            | `popover`            | `bg-popover`                | `oklch(1 0 0)`             | `oklch(0.179 0.004 286)`   |
| —                  | `--popover-foreground` | `popover-foreground` | `text-popover-foreground`   | `oklch(0.181 0.014 284.9)` | `oklch(0.944 0.005 286.3)` |
| `--bg-elevated`    | `--secondary`          | `secondary`          | `bg-secondary`              | `oklch(0.941 0.005 286.3)` | `oklch(0.22 0.01 285.6)`   |
| `--bg-elevated`    | `--muted`              | `muted`              | `bg-muted`                  | `oklch(0.941 0.005 286.3)` | `oklch(0.22 0.01 285.6)`   |
| `--text-secondary` | `--muted-foreground`   | `muted-foreground`   | `text-muted-foreground`     | `oklch(0.474 0.026 285.4)` | `oklch(0.651 0.018 285.9)` |
| `--bg-elevated`    | `--input`              | `input`              | `bg-input` / `border-input` | `oklch(0.941 0.005 286.3)` | `oklch(0.22 0.01 285.6)`   |
| `--bg-hover`       | `--accent`             | `accent` (neutral)   | `bg-accent`                 | `oklch(0.915 0.008 286.2)` | `oklch(0.255 0.011 285.6)` |

> `--secondary`, `--muted`, and `--input` all resolve to DS `--bg-elevated`
> per the "three roles, one surface" collapse in the design-system PRD.
> `--accent` is the **neutral** hover tint, not the brand color — the brand
> lives on `--primary`.

### Brand (Indigo)

| DS name      | CSS var                | Role           | Tailwind utility          | Light OKLCH                      | Dark OKLCH                      |
| ------------ | ---------------------- | -------------- | ------------------------- | -------------------------------- | ------------------------------- |
| brand        | `--primary`            | `primary`      | `bg-primary`              | `oklch(0.525 0.211 275.4)`       | `oklch(0.58 0.204 277.1)`       |
| brand-fg     | `--primary-foreground` | `primary-fg`   | `text-primary-foreground` | `oklch(1 0 0)`                   | `oklch(1 0 0)`                  |
| brand-hover  | `--primary-hover`      | (DS extension) | `bg-primary-hover`        | `oklch(0.585 0.204 277.1)`       | `oklch(0.68 0.158 276.9)`       |
| brand-muted  | `--primary-muted`      | (DS extension) | `bg-primary-muted`        | `oklch(0.525 0.211 275.4 / 12%)` | `oklch(0.58 0.204 277.1 / 15%)` |
| brand-subtle | `--primary-subtle`     | (DS extension) | `text-primary-subtle`     | `oklch(0.398 0.177 277.4)`       | `oklch(0.785 0.104 274.7)`      |

Brand indigo is the single accent: active tool, selection, focus ring, slider
thumb. The resting brand is `#4f52e0` on light and `#6264ef` on dark, a step
darker than Indigo 500, so that white text on it reaches a contrast of 4.5:1.
`--primary-hover` always **lifts toward lighter** — `#6366f1` (Indigo 500)
on light, `#818cf8` (Indigo 400) on dark. The raw hex sources differ per theme.

Browser text selection (`::selection`) is wired to `--primary` /
`--primary-foreground` in the base layer so marked text adopts the brand
indigo in both themes.

### Status

| DS name    | CSS var                    | Role           | Tailwind utility              | Light OKLCH               | Dark OKLCH                 |
| ---------- | -------------------------- | -------------- | ----------------------------- | ------------------------- | -------------------------- |
| success    | `--success`                | (DS extension) | `bg-success` / `text-success` | `oklch(0.627 0.17 149.2)` | `oklch(0.773 0.153 163.2)` |
| —          | `--success-foreground`     | (DS extension) | `text-success-foreground`     | `oklch(1 0 0)`            | `oklch(0.141 0.004 285.8)` |
| `--danger` | `--destructive`            | `destructive`  | `bg-destructive`              | `oklch(0.577 0.215 27.3)` | `oklch(0.577 0.215 27.3)`  |
| —          | `--destructive-foreground` | (DS extension) | `text-destructive-foreground` | `oklch(1 0 0)`            | `oklch(1 0 0)`             |
| —          | `--destructive-hover`      | (DS extension) | `bg-destructive-hover`        | `oklch(0.505 0.19 27.5)`  | `oklch(0.704 0.191 22.2)`  |

Status colors are reserved for their role per DS usage rules — never use
`--destructive` for neutral emphasis. `--destructive` is `#dc2626` in both themes:
white text on the DS `#ef4444` has a contrast of only 3.76:1.

### Borders, Rings, Track

| DS name       | CSS var          | Role           | Tailwind utility      | Light OKLCH                | Dark OKLCH                 |
| ------------- | ---------------- | -------------- | --------------------- | -------------------------- | -------------------------- |
| border        | `--border`       | `border`       | `border-border`       | `oklch(0.897 0.011 286.2)` | `oklch(0.255 0.011 285.6)` |
| border-hover  | `--border-hover` | (DS extension) | `border-border-hover` | `oklch(0.836 0.017 286)`   | `oklch(0.326 0.023 285.1)` |
| ring          | `--ring`         | `ring`         | `ring-ring`           | `oklch(0.525 0.211 275.4)` | `oklch(0.58 0.204 277.1)`  |
| `--bg-active` | `--track`        | (DS extension) | `bg-track`            | `oklch(0.885 0.011 286.2)` | `oklch(0.288 0.014 285.5)` |

Focus ring is always the brand color — `--ring` = `--primary`.

### Scoped Tokens (footnote)

`--checker-a` and `--checker-b` drive the preview-area transparency
checkerboard. They're intentionally **not** exposed as Tailwind color utilities
— there's no `bg-checker-a`. The two values live on `:root` / `.dark` so the
pattern retints with the theme, and the feature component that paints the
checkerboard reads the CSS variables directly via `var(--checker-a)`. No
component consumes them yet: the Color Picker's alpha track hard-codes its own
checkerboard colours (`src/components/ColorPicker.css`).

The **Design Grid** tokens are scoped the same way. Its fixed colours are the
same in both themes and live on `:root` only; the Padding opacity is the one
value that differs per theme. The component (`src/features/canvas/DesignGrid.tsx`)
references them with Tailwind's CSS-variable shorthand (`stroke-(--design-grid-path-boundary)`),
not with arbitrary values. Grid lines and axes use `currentColor` under
`text-foreground`, so they follow the theme without a token of their own.

| CSS var                           | Part              | Light                                  | Dark   |
| --------------------------------- | ----------------- | -------------------------------------- | ------ |
| `--design-grid-padding`           | Padding fill      | `oklch(0.801 0.089 19.2)` · `#f2a7a7`  | same   |
| `--design-grid-padding-opacity`   | Padding opacity   | `0.35`                                 | `0.15` |
| `--design-grid-path-boundary`     | Path Boundary     | `oklch(0.626 0.193 23)` · `#e5484d`    | same   |
| `--design-grid-keyline-landscape` | Keyline landscape | `oklch(0.606 0.219 292.7)` · `#8b5cf6` | same   |
| `--design-grid-keyline-portrait`  | Keyline portrait  | `oklch(0.769 0.165 70.1)` · `#f59e0b`  | same   |
| `--design-grid-keyline-square`    | Keyline square    | `oklch(0.696 0.149 162.5)` · `#10b981` | same   |
| `--design-grid-keyline-circle`    | Keyline circle    | `oklch(0.623 0.188 259.8)` · `#3b82f6` | same   |
| `--design-grid-spacing-gauge`     | Spacing Gauge     | `oklch(0.656 0.212 354.3)` · `#ec4899` | same   |

Rule of thumb: a token that belongs to exactly one feature and has no business
leaking into other components stays scoped like this. Keep it out of
`@theme inline`.

## Radii

One variable sets the derived scale below:

```css
--radius: 0.375rem; /* 6px */
```

Derived scale (exposed under Tailwind):

| Tailwind     | CSS var       | Formula          | Pixels | Use                                 |
| ------------ | ------------- | ---------------- | ------ | ----------------------------------- |
| `rounded-sm` | `--radius-sm` | `--radius - 4px` | 2px    | Focus ring of small inner elements. |
| `rounded-md` | `--radius-md` | `--radius - 2px` | 4px    | No component uses it at the moment. |
| `rounded-lg` | `--radius-lg` | `--radius`       | 6px    | No component uses it at the moment. |
| `rounded-xl` | `--radius-xl` | `--radius + 4px` | 10px   | No component uses it at the moment. |

### Radii of the beui look

Spec #352 moved the UI to rounder forms. Controls, islands, overlays and the Artboard take
these values. None of them depends on `--radius`.

| Tailwind         | Pixels | Use                                                                                                                                  |
| ---------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `rounded-full`   | —      | Badges and controls: buttons, inputs, sliders, toggle groups. Also the layer and icon rows, the toolbar and the Canvas Settings Bar. |
| `rounded-[13px]` | 13px   | Tooltips. One line looks like a pill, longer text gets rounded corners.                                                              |
| —                | 10px   | The pad of the color picker, set in `ColorPicker.css`: the 24px of the popover less its 14px padding.                                |
| `rounded-2xl`    | 16px   | Highlight ring of a section opened from a strip.                                                                                     |
| `rounded-[28px]` | 28px   | Artboard.                                                                                                                            |
| `rounded-3xl`    | 24px   | Islands and overlays: panels, popovers, color picker, dialogs.                                                                       |

## Shadow

`shadow-island` lifts the islands, the toolbar and the Canvas Settings Bar off the
Page. Its value is `--shadow-island` in `src/index.css` and differs per theme.

## Layout

The chrome floats over the canvas. Tokens in `:root` of `src/index.css` place its parts.

| Token                  | Value     | Used by                                       |
| ---------------------- | --------- | --------------------------------------------- |
| `--top-bar-height`     | `3.5rem`  | `TopBar`, and through `--island-top` `Island` |
| `--island-width`       | `248px`   | `Island`, `PanelSection`                      |
| `--island-strip-width` | `44px`    | `Island`, `PanelSection`                      |
| `--island-inset`       | `0.75rem` | `Island`: its gap to the window's other edges |
| `--z-chrome`           | `10`      | `TopBar`, `Island`, toolbar, settings bar     |
| `--z-overlay`          | `50`      | `Popover`, `AlertDialog`                      |

Use them as `h-(--top-bar-height)` or `z-(--z-chrome)`. A bare `z-10` is only for stacking
inside one component. `--island-top` is the top bar plus `0.5rem`. The tooltip keeps `z-[10002]`.

## Control height

| Control                 | Height | Tailwind |
| ----------------------- | ------ | -------- |
| Controls in the islands | 32px   | `h-8`    |
| Export buttons          | 40px   | `h-10`   |

`Button` is 32px in `default` and `icon`, and 40px in `lg`. Text fields, `Slider`,
`Segmented`, the tool buttons and the layer and icon rows are 32px. The close button
of the color picker stays at 24px (`icon-sm`).

## Text fields

Every text field takes its look from `INPUT_SURFACE_CLASSES` in
`src/components/primitives/Input.tsx`.

| State    | Look                                                          |
| -------- | ------------------------------------------------------------- |
| Rest     | `bg-input`, no visible border                                 |
| Hover    | `border-border-hover`                                         |
| Focus    | a solid 2px ring in `--ring`, as on `Button`, and no border   |
| Invalid  | `border-destructive` and a 2px ring in `--destructive` at 25% |
| Disabled | 50% opacity and no pointer events (`INPUT_DISABLED_CLASSES`)  |

The classes sit on the input itself, or on a container whose direct child is a
borderless input. The variants `field-focus:` and `field-invalid:` in
`src/index.css` match both cases. Invalid wins over focus, and focus over hover.
Forced colours drop the ring, so a focused field gets an outline there.
Invalid follows `aria-invalid` on the input. No field sets it yet, because a
field restores its last value when the entry can't be read.

## Type Scale

Base is 16px (browser default). Tailwind's `text-*` utilities are overridden
via `@theme inline` to target DS pixel sizes:

| Utility     | Size | Line height | Role                                                          |
| ----------- | ---- | ----------- | ------------------------------------------------------------- |
| `text-xs`   | 10px | 1.2         | Labels, eyebrows, status readouts.                            |
| `text-sm`   | 11px | 1.3         | Mono captions, empty-state hints, `Button` in size `sm`.      |
| `text-md`   | 12px | 1.3         | Buttons, fields, sliders, island titles, icon and layer rows. |
| `text-base` | 13px | 1.5         | Body copy (applied globally on `<body>`).                     |
| `text-lg`   | 14px | 1.4         | Subsection titles.                                            |
| `text-xl`   | 18px | 1.3         | Section / h2.                                                 |
| `text-2xl`  | 34px | 1.1         | Display / page title.                                         |

The 16px base matters for two reasons:

1. `rem`-based values in third-party code still resolve against `16px`, which
   keeps vendor math predictable.
2. Browser zoom and OS font-scale settings are preserved — sizing off anything
   but the browser default breaks accessibility.

Don't redefine these per component. If a new surface needs 15px text, add a
new `text-*` step to `@theme inline` rather than one-off `text-[15px]`.

### Fonts

| Utility     | Family                                                                  |
| ----------- | ----------------------------------------------------------------------- |
| `font-sans` | `system-ui`, `sans-serif`.                                              |
| `font-mono` | `ui-monospace`, `'SF Mono'`, `'Cascadia Code'`, `'Menlo'`, `monospace`. |

The sans stack is the platform UI font: San Francisco on Apple, Segoe UI on
Windows, Cantarell/Roboto on Linux. No webfont is shipped — the browser uses
whatever the OS hands it. This trades cross-OS visual consistency for native
rendering quality (notably SF's optical sizing at 11–13 px). `tabular-nums` is
applied globally on `<body>`, so all inputs render fixed-width figures in the
sans stack without opting in — `font-mono` is reserved for genuinely monospace
contexts (code, token specimens), not numeric inputs.

## Spacing

Tailwind's default 4px scale is preserved. The DS uses a **restricted** subset:

| Usable steps       | Typical role                         |
| ------------------ | ------------------------------------ |
| `1` / `p-1` (4px)  | Micro gutters inside tight controls. |
| `2` / `p-2` (8px)  | Icon padding, small gaps.            |
| `3` / `p-3` (12px) | Default control padding, row gaps.   |
| `4` / `p-4` (16px) | Section padding inside panels.       |
| `6` / `p-6` (24px) | Panel inset, dialog padding.         |
| `8` / `p-8` (32px) | Hero / empty-state padding.          |

**Avoid `p-5`, `p-7`, `m-5`, `m-7`** (and their axis variants `px-5`, `py-7`,
etc.). The gap is intentional: the DS density picks up a coarser rhythm than
Tailwind's full scale, and the "forbidden" steps are where the rhythm breaks
— 20px and 28px don't align with the 8px column the rest of the app rides.
If a layout "wants" 20px, the right answer is almost always 16px or 24px,
not `p-5`.

"Gap on purpose" — same principle as unassigned keyboard shortcuts. The
easiest way to keep a system consistent is to make inconsistent choices
inconvenient.

## Motion

Motion tokens live in `:root` and are re-exposed via `@theme inline`. Tailwind's
own transition defaults (`--default-transition-duration` and
`--default-transition-timing-function`) are overridden so every `transition-*`
utility — `transition-colors`, `transition-opacity`, etc. — picks up DS values
without per-call-site `duration-*` / `ease-*`. Components that genuinely need a
different cadence (e.g. slide indicators) opt out explicitly.

| Concern          | Value                                        | Notes                                                                                         |
| ---------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Curve            | `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` | Bound to `--default-transition-timing-function` and to Tailwind's `ease-out` utility.         |
| Default duration | `120ms`                                      | Bound to `--default-transition-duration`. Hover, focus, pressed, and color/border swaps.      |
| Pill slide       | `duration-200`                               | Marker of `ToggleGroup` (toolbar, `Segmented`). It sets the duration with an explicit class.  |
| Press feedback   | `active:scale-[0.97]`                        | Tactile compress on `:active`. Snaps instantly — `transition-colors` doesn't cover transform. |
| Reduced motion   | `@media (prefers-reduced-motion: reduce)`    | Global base-layer rule collapses animations and transitions to ~0.                            |

### What moves

- **Animated:** folding, opening and closing, press feedback, the change of
  an active selection, and the handle and fill of `Slider`. They follow the
  pointer without a transition while dragging, and glide after a click on the
  track, a key or a change from outside.
  Press feedback animates only in beui components, such as `Button`. The others
  keep the instant `active:scale-[0.97]` from the table above. `Button` also
  changes its colour while pressed, so the press shows under reduced motion.
- **Never animated:** shapes on the canvas and numbers in fields.
- **A transition takes at most 250ms.** New input interrupts a running one.
  A spring counts as finished once it stays within 1% of its target. Every
  `motion` transition is a constant in `src/components/primitives/transitions.ts`,
  tested against that limit. Don't write a duration into a component.
- **Features don't import `motion`.** ESLint rejects it in `src/features/`. A
  feature gets its animation from a component in `src/components/`.
- **A shortcut takes effect at once.** The animation runs alongside and blocks
  nothing.
- **No sounds.**

### Reduced motion

Under reduced motion every change is immediate. CSS and `motion` each need their
own switch.

**CSS.** Reduced-motion suppression is deliberately authored at the **token layer**
(base CSS) rather than per-component: every component inherits the reduction
without re-authoring. The rule collapses `animation-duration`,
`animation-iteration-count`, `transition-duration`, `transition-delay`, and
`scroll-behavior`; `transform` itself is left alone, because popovers
and tooltips are positioned with it.

**`motion`.** The CSS rule does not reach animations that `motion` runs in
JavaScript. `followReducedMotion` in `src/lib/reducedMotion.ts` sets motion's
global `skipAnimations` flag and follows the system setting while the app is
open. `src/main.tsx` and `.storybook/preview.ts` call it once. It covers
`animate`, `exit` and `layout` on every element. It does not cover `useSpring`,
so a component that uses it must check `useReducedMotion` itself.

## Where to change things

| Want to change…                                   | Where                                                                 |
| ------------------------------------------------- | --------------------------------------------------------------------- |
| A color, radius, spacing knob, type size, motion. | [`src/index.css`](../src/index.css) — token layer.                    |
| A default variant, a forwarded ref, extra props.  | `src/components/primitives/<Name>.tsx` — wrapper layer.               |
| A structural change to a vendor primitive.        | Fork it; see [`docs/ui-primitives.md`](./ui-primitives.md) Pattern 3. |

If the change is expressible as a CSS variable, it belongs here. If it's only
expressible in TSX, it belongs in a primitive wrapper.
