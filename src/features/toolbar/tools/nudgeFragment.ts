import { match } from 'ts-pattern'

import type { CanvasEvent, KeyInput } from '@/features/canvas/input/events'
import type { Modifiers } from '@/features/canvas/input/events'
import type { Vec2 } from '@/lib/geometry/vec2'
import { isSelectable } from '@/lib/selection'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'
import { anyGestureDraftActiveAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { moveSelectionCommand } from '@/store/commands/moveSelection'

import { isNudging, type NudgeState } from './nudgeState'
import { commit, type Read, stay, to, type Transition } from './types'

export type { NudgeState }

export type NudgeDraft = { ids: string[]; dx: number; dy: number }

const ARROW_DIRECTIONS = new Map<string, Vec2>([
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
])

export function isArrowKey(key: string): boolean {
  return ARROW_DIRECTIONS.has(key)
}

// The fragment takes arrow keys in idle (to start) and while nudging, never
// during a pointer gesture: one gesture at a time.
export function nudgeCapturesKey(state: { s: string }, { key }: KeyInput): boolean {
  return (state.s === 'idle' || isNudging(state)) && isArrowKey(key)
}

export function nudgeDraftOf(state: { s: string }): NudgeDraft | null {
  if (!isNudging(state)) return null
  return { ids: state.ids, dx: state.delta.x, dy: state.delta.y }
}

export function nudgeGestureOf(state: { s: string }): ActiveGesture | null {
  const draft = nudgeDraftOf(state)
  return draft ? { kind: 'nudge', draft } : null
}

function step(key: string, mods: Modifiers, delta: Vec2): Vec2 {
  const direction = ARROW_DIRECTIONS.get(key) ?? { x: 0, y: 0 }
  const scale = mods.shift ? 10 : mods.alt ? 0.1 : 1
  return { x: delta.x + direction.x * scale, y: delta.y + direction.y * scale }
}

// The first arrow key-down starts the draft, so the Nudge Set is read here (I11).
export function startNudge(ev: CanvasEvent & { type: 'key-down' }, read: Read): NudgeState | null {
  if (!isArrowKey(ev.key) || read(anyGestureDraftActiveAtom)) return null
  const shapes = read(activeIconAtom).shapes
  const ids = read(selectedIdsAtom).filter((id) => {
    const shape = shapes.find((s) => s.id === id)
    return shape !== undefined && isSelectable(shape)
  })
  if (ids.length === 0) return null
  return { s: 'nudging', ids, delta: step(ev.key, ev.mods, { x: 0, y: 0 }), held: [ev.key] }
}

export function reduceNudge<I extends { s: 'idle' }>(
  st: NudgeState,
  ev: CanvasEvent,
  idle: I,
): Transition<NudgeState | I> {
  type Out = Transition<NudgeState | I>
  return match(ev)
    .with({ type: 'key-down' }, (e): Out => {
      if (!isArrowKey(e.key)) return stay(st)
      const held = st.held.includes(e.key) ? st.held : [...st.held, e.key]
      return to({ ...st, delta: step(e.key, e.mods, st.delta), held })
    })
    .with({ type: 'key-up' }, (e): Out => {
      const held = st.held.filter((key) => key !== e.key)
      if (held.length > 0) return held.length === st.held.length ? stay(st) : to({ ...st, held })
      const { ids, delta } = st
      if (delta.x === 0 && delta.y === 0) return to(idle)
      return to(idle, commit(moveSelectionCommand, { ids, dx: delta.x, dy: delta.y }))
    })
    .with({ type: 'cancel' }, (): Out => to(idle))
    .otherwise(() => stay(st))
}
