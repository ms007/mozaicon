import { type Atom, atom, type PrimitiveAtom, type WritableAtom } from 'jotai'

import type { CanvasEvent } from '@/features/canvas/input/events'
import { isNudging } from '@/features/toolbar/tools/nudgeState'
import type { JotaiStore } from '@/features/toolbar/tools/registry'
import type { Tool, Transition } from '@/features/toolbar/tools/types'
import { activeIconAtom } from '@/store/atoms/project'

const stateAtoms = new WeakMap<object, PrimitiveAtom<unknown>>()

function writableStateAtom<S extends { s: string }>(tool: Tool<S>): PrimitiveAtom<S> {
  let stateAtom = stateAtoms.get(tool)
  if (!stateAtom) {
    stateAtom = atom<unknown>(tool.initial)
    stateAtom.debugLabel = `toolState:${tool.id}`
    stateAtoms.set(tool, stateAtom)
  }
  // The WeakMap erases S; the atom was created from this very tool's `initial`.
  return stateAtom as PrimitiveAtom<S>
}

export function toolStateAtom<S extends { s: string }>(tool: Tool<S>): Atom<S> {
  return writableStateAtom(tool)
}

export type ApplyOptions = { oneShot: boolean }
export type ApplyResult = { completed: boolean }

export function applyTransition<S extends { s: string }>(
  store: JotaiStore,
  tool: Tool<S>,
  transition: Transition<S>,
  { oneShot }: ApplyOptions,
): ApplyResult {
  const stateAtom = writableStateAtom(tool)
  const iconBefore = store.get(activeIconAtom)
  const before = store.get(stateAtom)

  if (before !== transition.state) store.set(stateAtom, transition.state)

  for (const { command, payload } of transition.commits) {
    // commit<P>() paired command and payload at creation; the list erases P.
    store.set(command as WritableAtom<null, [unknown], void>, payload)
  }

  // A nudge is not the tool's own work: a draw tool stays active after one.
  const countsForOneShot = oneShot && !isNudging(before)
  return { completed: countsForOneShot && store.get(activeIconAtom) !== iconBefore }
}

export function sendToolEvent<S extends { s: string }>(
  store: JotaiStore,
  tool: Tool<S>,
  ev: CanvasEvent,
  options: ApplyOptions,
): ApplyResult {
  const state = store.get(writableStateAtom(tool))
  const transition = tool.reduce(state, ev, store.get)
  return applyTransition(store, tool, transition, options)
}

// The reset after a throwing transition (docs/tools.md): a tool stuck in a
// drafting state would keep its derived draft and with it the command freeze.
export function resetToolState<S extends { s: string }>(store: JotaiStore, tool: Tool<S>): void {
  store.set(writableStateAtom(tool), tool.initial)
}
