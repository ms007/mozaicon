import { atom } from 'jotai'

import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { activeHistoryAtom, updateHistoryAtom } from '@/store/atoms/history'
import { activeIconAtom, activeIconIdAtom } from '@/store/atoms/project'
import { restoreSelectionAtom } from '@/store/atoms/selection'

import { closeLiveEditAtom } from './liveEdit'

export const undoCommand = atom(null, (get, set) => {
  if (get(isGestureActiveAtom)) return
  set(closeLiveEditAtom, 'commit')
  const { undo, redo } = get(activeHistoryAtom)
  const entry = undo.at(-1)
  if (!entry) return
  set(activeIconAtom, entry.before)
  set(restoreSelectionAtom, entry.selectionBefore)
  set(updateHistoryAtom, get(activeIconIdAtom), () => ({
    undo: undo.slice(0, -1),
    redo: [...redo, entry],
  }))
})

export const redoCommand = atom(null, (get, set) => {
  if (get(isGestureActiveAtom)) return
  set(closeLiveEditAtom, 'commit')
  const { undo, redo } = get(activeHistoryAtom)
  const entry = redo.at(-1)
  if (!entry) return
  set(activeIconAtom, entry.after)
  set(restoreSelectionAtom, entry.selectionAfter)
  set(updateHistoryAtom, get(activeIconIdAtom), () => ({
    undo: [...undo, entry],
    redo: redo.slice(0, -1),
  }))
})
