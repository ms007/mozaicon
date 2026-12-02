import { atom } from 'jotai'

import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { liveEditAtom, redoStackAtom, undoStackAtom } from '@/store/atoms/history'
import { projectAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'

export type LiveEditOutcome = 'commit' | 'revert'
export type EndLiveEdit = (outcome: LiveEditOutcome) => void

export const closeLiveEditAtom = atom(null, (get, set, outcome: LiveEditOutcome) => {
  const edit = get(liveEditAtom)
  if (!edit) return
  set(liveEditAtom, null)

  if (outcome === 'revert') {
    set(projectAtom, edit.base)
    return
  }

  const after = get(projectAtom)
  if (after === edit.base) return
  set(undoStackAtom, (s) => [
    ...s,
    {
      label: edit.label,
      before: edit.base,
      after,
      selectionBefore: edit.baseSelection,
      selectionAfter: edit.baseSelection,
    },
  ])
  set(redoStackAtom, [])
})

const endNothing: EndLiveEdit = () => undefined

export const beginLiveEditAtom = atom(null, (get, set): EndLiveEdit => {
  if (get(isGestureActiveAtom)) return endNothing
  set(closeLiveEditAtom, 'commit')

  const token = {}
  set(liveEditAtom, {
    token,
    base: get(projectAtom),
    baseSelection: get(selectedIdsAtom),
    label: '',
  })

  return (outcome) => {
    if (get(liveEditAtom)?.token !== token) return
    set(closeLiveEditAtom, outcome)
  }
})
