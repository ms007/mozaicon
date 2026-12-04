import { atom } from 'jotai'

import type { Icon } from '@/types/shapes'

import { isGestureActiveAtom } from './gesture'
import { activeIconAtom, activeIconIdAtom } from './project'

export type HistoryEntry = {
  label: string
  before: Icon
  after: Icon
  selectionBefore: string[]
  selectionAfter: string[]
}

export type IconHistory = {
  undo: HistoryEntry[]
  redo: HistoryEntry[]
}

export type LiveEdit = {
  token: object
  base: Icon
  baseSelection: string[]
  label: string
}

const EMPTY_HISTORY: IconHistory = { undo: [], redo: [] }

const historiesAtom = atom<ReadonlyMap<string, IconHistory>>(new Map())

export const liveEditAtom = atom<LiveEdit | null>(null)

export const activeHistoryAtom = atom(
  (get) => get(historiesAtom).get(get(activeIconIdAtom)) ?? EMPTY_HISTORY,
)

export const updateHistoryAtom = atom(
  null,
  (_get, set, iconId: string, update: (history: IconHistory) => IconHistory) => {
    set(historiesAtom, (prev) => {
      const next = new Map(prev)
      next.set(iconId, update(prev.get(iconId) ?? EMPTY_HISTORY))
      return next
    })
  },
)

export const pushHistoryEntryAtom = atom(null, (_get, set, iconId: string, entry: HistoryEntry) => {
  set(updateHistoryAtom, iconId, (h) => ({ undo: [...h.undo, entry], redo: [] }))
})

export const discardHistoryAtom = atom(null, (get, set, iconId: string) => {
  if (!get(historiesAtom).has(iconId)) return
  set(historiesAtom, (prev) => {
    const next = new Map(prev)
    next.delete(iconId)
    return next
  })
})

export const resetAllHistoryAtom = atom(null, (_get, set) => {
  set(historiesAtom, new Map())
})

const liveEditChangedAtom = atom((get) => {
  const edit = get(liveEditAtom)
  return edit !== null && get(activeIconAtom) !== edit.base
})

export const canUndoAtom = atom(
  (get) =>
    (get(activeHistoryAtom).undo.length > 0 || get(liveEditChangedAtom)) &&
    !get(isGestureActiveAtom),
)
export const canRedoAtom = atom(
  (get) =>
    get(activeHistoryAtom).redo.length > 0 &&
    !get(liveEditChangedAtom) &&
    !get(isGestureActiveAtom),
)
