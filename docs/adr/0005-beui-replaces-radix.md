# beui replaces Radix

Status: carried out. The last Radix component left with #364, and `radix-ui` is no longer in `package.json`. The text below describes the state before the move.

## Context

The UI moves to the look and motion of [beui](https://beui.dev) (spec #352). beui is a shadcn registry of React source files, not a package. None of the 18 entries checked for the spec uses Radix. Each brings its own focus, keyboard and positioning code.

Our controls and overlays sit on Radix today, through the vendored shadcn files. Radix is a maintained package, so its fixes reach us with a version bump.

## Decision

- **beui replaces Radix, one component per pull request.** Where beui has no counterpart, such as the toggle group, we build the component ourselves in the same style. At the end `radix-ui` leaves `package.json`.
- **beui files are vendored by hand** into `src/components/ui/beui/`, and app code reaches them only through `src/components/primitives/`. The steps are in `docs/ui-primitives.md`.
- **`motion` runs the animations.** `followReducedMotion` in `src/lib/reducedMotion.ts` turns them off under reduced motion for the whole app.

## Considered options

- **Keep Radix and restyle it.** Rejected: beui's motion lives inside its components, together with their open state and positioning. We would have to rebuild it on top of Radix for every component.
- **Use beui for some components and keep Radix for the overlays.** Rejected: the app would carry two systems for focus, Escape and outside clicks, and an overlay of one could open inside an overlay of the other.

## Consequences

- **We maintain the focus and keyboard code.** That covers focus traps, focus return, arrow keys, Escape, outside clicks and ARIA attributes. An upstream fix reaches us only when someone vendors the file again.
- Every replaced overlay keeps its tests for Escape, outside click and focus return, because no package guarantees them any more.
- beui closes an overlay from its own key listener, so ESLint allows key listeners in `src/components/ui/beui/`. The Keyboard Router must leave Escape alone while such an overlay is open (#360). That lands before the first beui overlay.
- Until the last step, Radix and beui components run side by side.

## What it turned out to be

Of the nine primitives only `Button` and `Tooltip` wrap a vendored component. `Popover`, `AlertDialog`, `Collapsible` and `Slider` are forks, and `Input`, `ToggleGroup` and `Badge` are our own. beui gave us the look, the motion and the focus code to start from, not components we update.

So the helpers behind the forks are our code as well: the layer stack, `useDismiss`, `useFocusTrap`, the focus helpers, `useSlider` and the springs live in `src/components/primitives/`, under our lint rules. ESLint allows key listeners there in `overlay/` next to the Keyboard Router. `src/components/ui/beui/` holds only what `button-base` and `tooltip` need, unchanged except for one patch file. See `docs/ui-primitives.md` § What is vendored and what is ours.
