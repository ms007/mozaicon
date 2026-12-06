import type { createStore } from 'jotai'

import { isGestureActiveAtom } from '@/store/atoms/gesture'
import {
  canRedoAtom,
  canUndoAtom,
  liveEditAtom,
  resetAllHistoryAtom,
  updateHistoryAtom,
} from '@/store/atoms/history'
import { activeIconAtom, activeIconIdAtom, projectAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { redoCommand, undoCommand } from '@/store/commands/historyCommands'
import type { Icon, Project } from '@/types/shapes'

type Store = ReturnType<typeof createStore>

export type HistoryState = {
  project: Project
  icon: Icon
  selection: string[]
}

export function resetHistory(store: Store): void {
  store.set(resetAllHistoryAtom)
}

export function seedRedoStep(store: Store): void {
  const icon = store.get(activeIconAtom)
  const selection = store.get(selectedIdsAtom)
  store.set(updateHistoryAtom, store.get(activeIconIdAtom), (h) => ({
    undo: h.undo,
    redo: [
      ...h.redo,
      {
        label: 'seeded',
        before: icon,
        after: icon,
        selectionBefore: selection,
        selectionAfter: selection,
      },
    ],
  }))
}

export function readState(store: Store): HistoryState {
  return {
    project: store.get(projectAtom),
    icon: store.get(activeIconAtom),
    selection: store.get(selectedIdsAtom),
  }
}

function assertSettled(store: Store, what: string): void {
  if (store.get(isGestureActiveAtom)) {
    throw new Error(`${what}: a gesture is active, undo/redo is frozen`)
  }
  if (store.get(liveEditAtom) !== null) {
    throw new Error(`${what}: a Live Edit is open, undo/redo would commit it`)
  }
}

function assertRoundTrip(store: Store, original: HistoryState, what: string): void {
  const now = readState(store)
  const sameProject = JSON.stringify(now.project) === JSON.stringify(original.project)
  const sameSelection = JSON.stringify(now.selection) === JSON.stringify(original.selection)
  if (!sameProject || !sameSelection) {
    throw new Error(`${what}: undo/redo round trip did not restore the state it started from`)
  }
}

function walk(store: Store, forward: 'undo' | 'redo', what: string): number {
  assertSettled(store, what)
  const original = readState(store)
  const can = forward === 'undo' ? canUndoAtom : canRedoAtom
  const step = forward === 'undo' ? undoCommand : redoCommand
  const back = forward === 'undo' ? redoCommand : undoCommand
  let steps = 0
  while (store.get(can)) {
    store.set(step)
    steps++
  }
  for (let i = 0; i < steps; i++) store.set(back)
  assertRoundTrip(store, original, what)
  return steps
}

export function countUndoSteps(store: Store): number {
  return walk(store, 'undo', 'countUndoSteps')
}

export function countRedoSteps(store: Store): number {
  return walk(store, 'redo', 'countRedoSteps')
}

function peek(store: Store, direction: 'undo' | 'redo'): HistoryState {
  const what = direction === 'undo' ? 'peekUndo' : 'peekRedo'
  assertSettled(store, what)
  if (!store.get(direction === 'undo' ? canUndoAtom : canRedoAtom)) {
    throw new Error(`${what}: nothing to ${direction}`)
  }
  const original = readState(store)
  store.set(direction === 'undo' ? undoCommand : redoCommand)
  const seen = readState(store)
  store.set(direction === 'undo' ? redoCommand : undoCommand)
  assertRoundTrip(store, original, what)
  return seen
}

export function peekUndo(store: Store): HistoryState {
  return peek(store, 'undo')
}

export function peekRedo(store: Store): HistoryState {
  return peek(store, 'redo')
}
