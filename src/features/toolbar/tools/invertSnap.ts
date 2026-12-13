import type { CanvasEvent, KeyInput } from '@/features/canvas/input/events'

export type InvertSnap = { invertSnap: boolean }

function isInvertSnapKey({ key, code }: KeyInput): boolean {
  return key.toLowerCase() === 'g' || code === 'KeyG'
}

// Ctrl+G and Cmd+G stay free; once G is down its release is taken whatever the modifiers.
function takesInvertSnapKey(held: boolean, input: KeyInput): boolean {
  return isInvertSnapKey(input) && (held || !(input.mods.ctrl || input.mods.meta))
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

export function effectiveSnap(setting: boolean, { invertSnap }: InvertSnap): boolean {
  return setting !== invertSnap
}
