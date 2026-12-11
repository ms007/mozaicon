import type { Vec2 } from '@/lib/geometry/vec2'

export type NudgeState = {
  s: 'nudging'
  ids: string[]
  delta: Vec2
  held: readonly string[]
}

export function isNudging(state: { s: string }): state is NudgeState {
  return state.s === 'nudging'
}
