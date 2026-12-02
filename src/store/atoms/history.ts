import { atom } from 'jotai'

import type { Project } from '@/types/shapes'

import { isGestureActiveAtom } from './gesture'
import { projectAtom } from './project'

export type HistoryEntry = {
  label: string
  before: Project
  after: Project
  selectionBefore: string[]
  selectionAfter: string[]
}

export type LiveEdit = {
  token: object
  base: Project
  baseSelection: string[]
  label: string
}

export const undoStackAtom = atom<HistoryEntry[]>([])
export const redoStackAtom = atom<HistoryEntry[]>([])
export const liveEditAtom = atom<LiveEdit | null>(null)

const liveEditChangedAtom = atom((get) => {
  const edit = get(liveEditAtom)
  return edit !== null && get(projectAtom) !== edit.base
})

export const canUndoAtom = atom(
  (get) => (get(undoStackAtom).length > 0 || get(liveEditChangedAtom)) && !get(isGestureActiveAtom),
)
export const canRedoAtom = atom(
  (get) => get(redoStackAtom).length > 0 && !get(liveEditChangedAtom) && !get(isGestureActiveAtom),
)
