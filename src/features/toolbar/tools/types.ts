import type { Atom, WritableAtom } from 'jotai'

import type { CanvasEvent, KeyInput } from '@/features/canvas/input/events'
import type { ActiveGesture } from '@/store/atoms/gestures/activeGesture'

export type { ActiveGesture, TranslationDraft } from '@/store/atoms/gestures/activeGesture'

export type ToolId = 'select' | 'rect'

export type ToolMode = 'oneShot' | 'sticky'

export type Read = <V>(atom: Atom<V>) => V

export type Commit = {
  readonly command: WritableAtom<null, [never], void>
  readonly payload: unknown
}

export type Transition<S> = { state: S; commits: readonly Commit[] }

export interface Tool<S extends { s: string }> {
  id: ToolId
  initial: S
  reduce(state: S, ev: CanvasEvent, read: Read): Transition<S>
  isBusy(state: S): boolean
  gesture(state: S, read: Read): ActiveGesture | null
  capturesKey(state: S, input: KeyInput): boolean
  dragThreshold(state: S): number
  cursor(state: S): string
  hoveredId(state: S): string | null
}

export type AnyTool = Tool<{ s: string }>

export function commit<P>(command: WritableAtom<null, [P], void>, payload: P): Commit {
  return { command, payload }
}

export function to<S>(state: S, ...commits: Commit[]): Transition<S> {
  return { state, commits }
}

export function stay<S>(state: S, ...commits: Commit[]): Transition<S> {
  return { state, commits }
}
