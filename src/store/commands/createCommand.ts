import { atom, type Getter, type Setter } from 'jotai'

import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { activeHistoryAtom, liveEditAtom, pushHistoryEntryAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { commitSelectionAtom, selectedIdsAtom } from '@/store/atoms/selection'
import type { Icon } from '@/types/shapes'

import { closeLiveEditAtom } from './liveEdit'

export type CommandResult = {
  icon?: Icon
  selection?: string[]
}

export function createCommand<Payload>(
  label: string,
  apply: (icon: Icon, payload: Payload, selection: string[]) => CommandResult,
) {
  return atom(null, (get, set, payload: Payload) => {
    if (get(isGestureActiveAtom)) return

    const edit = get(liveEditAtom)
    if (edit && (edit.label === '' || edit.label === label)) {
      if (edit.label === '') set(liveEditAtom, { ...edit, label })
      const afterIcon = apply(edit.base, payload, edit.baseSelection).icon ?? edit.base
      set(activeIconAtom, afterIcon)
      return
    }
    if (edit) set(closeLiveEditAtom, 'commit')

    const beforeIcon = get(activeIconAtom)
    const selectionBefore = get(selectedIdsAtom)
    const result = apply(beforeIcon, payload, selectionBefore)

    const afterIcon = result.icon ?? beforeIcon
    const { changed: selChanged, ids: selectionAfter } = result.selection
      ? set(commitSelectionAtom, { ids: result.selection, doc: afterIcon })
      : { changed: false, ids: selectionBefore }

    const iconChanged = afterIcon !== beforeIcon
    if (!iconChanged && !selChanged) return

    // Figma rule (ADR 0002): a selection-only change made while redo is available must not discard it
    if (!iconChanged && get(activeHistoryAtom).redo.length > 0) return

    if (iconChanged) set(activeIconAtom, afterIcon)

    set(pushHistoryEntryAtom, beforeIcon.id, {
      label,
      before: beforeIcon,
      after: get(activeIconAtom),
      selectionBefore,
      selectionAfter,
    })
  })
}

export function createProjectCommand<Payload = undefined>(
  run: (get: Getter, set: Setter, payload: Payload) => void,
) {
  return atom(null, (get, set, ...args: undefined extends Payload ? [] : [Payload]) => {
    if (get(isGestureActiveAtom)) return
    set(closeLiveEditAtom, 'commit')
    const [payload] = args as [Payload]
    run(get, set, payload)
  })
}
