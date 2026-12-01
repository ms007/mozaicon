import { atom } from 'jotai'

import { liveEditAtom, redoStackAtom, undoStackAtom } from './history'
import { projectAtom } from './project'
import { selectedIdsAtom } from './selection'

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

export const beginLiveEditAtom = atom(null, (get, set): EndLiveEdit => {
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
