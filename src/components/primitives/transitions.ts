// FORKED from beui: lib/ease.ts, 2027-01-01.
//
// Every `motion` transition of the app, also for the vendored beui files, which import them
// from here. SPRING_PANEL, SPRING_LAYOUT and SPRING_GLIDE are faster than upstream, so that
// they settle within our 250ms limit. `transitions.test.ts` fails if a transition takes
// longer. The upstream tokens that nothing here uses are left out.

export const EASE_OUT = [0.16, 1, 0.3, 1] as const

/** Press feedback on buttons and other tappable surfaces. */
export const SPRING_PRESS = {
  type: 'spring',
  stiffness: 500,
  damping: 30,
  mass: 0.6,
} as const

/** Overlay panel entrances. */
export const SPRING_PANEL = {
  type: 'spring',
  stiffness: 1075,
  damping: 64,
  mass: 0.5,
} as const

/** Layout glides: folding sections, the width of an island, indicators. */
export const SPRING_LAYOUT = {
  type: 'spring',
  stiffness: 608,
  damping: 41.6,
  mass: 0.6,
} as const

/**
 * Handles and fills of a slider. It has no `type`, because it goes to `animate` next to one.
 * Critically damped, so the value never rebounds off an end.
 */
export const SPRING_GLIDE = {
  stiffness: 700,
  damping: 42,
  mass: 0.5,
} as const

/** Opacity of a panel or of folding content on its way out, and of a popover both ways. */
export const FADE_QUICK = { duration: 0.12, ease: EASE_OUT } as const

/** Opacity of folding content on its way in. */
export const FADE_IN = { duration: 0.18, ease: EASE_OUT } as const

export const BACKDROP_IN = { duration: 0.2, ease: EASE_OUT } as const
export const BACKDROP_OUT = { duration: 0.15, ease: EASE_OUT } as const

const EASE_UNFOLD = [0.2, 0, 0.2, 1] as const

/** A dialog that unfolds from its centre, and folds back. */
export const UNFOLD = { duration: 0.25, ease: EASE_UNFOLD } as const
export const FOLD = { duration: 0.18, ease: EASE_UNFOLD } as const
