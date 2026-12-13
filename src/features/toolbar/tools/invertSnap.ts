import type { CanvasEvent, KeyInput } from '@/features/canvas/input/events'

export type InvertSnap = { invertSnap: boolean }

// `snap` is the setting read at drag-start.
export type GestureSnap = InvertSnap & { snap: boolean }

function isInvertSnapKey({ key, code }: KeyInput): boolean {
  return key.toLowerCase() === 'g' || code === 'KeyG'
}

// While G is held, a Ctrl+G can only be its auto-repeat: letting it through would open
// the browser's find bar mid-drag. Its release has to end the inversion in any case.
function takesInvertSnapKey(held: boolean, input: KeyInput): boolean {
  return isInvertSnapKey(input) && (held || !(input.mods.ctrl || input.mods.meta))
}

export function isInvertSnapHeld(heldKeys: readonly KeyInput[]): boolean {
  return heldKeys.some((input) => takesInvertSnapKey(false, input))
}

// Draw, move and resize states carry `invertSnap` from the press on; marquee and idle don't.
export function invertSnapCapturesKey(
  state: { s: string; invertSnap?: boolean },
  input: KeyInput,
): boolean {
  return state.invertSnap !== undefined && takesInvertSnapKey(state.invertSnap, input)
}

export function withInvertSnapKey<S extends InvertSnap>(st: S, ev: CanvasEvent): S {
  if (ev.type !== 'key-down' && ev.type !== 'key-up') return st
  if (!takesInvertSnapKey(st.invertSnap, ev)) return st
  const held = ev.type === 'key-down'
  return held === st.invertSnap ? st : { ...st, invertSnap: held }
}

export function effectiveSnap({ snap, invertSnap }: GestureSnap): boolean {
  return snap !== invertSnap
}
