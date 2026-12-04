import { newId } from '@/lib/ids'
import { discardHistoryAtom, pushHistoryEntryAtom } from '@/store/atoms/history'
import { activeIconAtom, projectAtom, shapeAtom } from '@/store/atoms/project'
import {
  forgetSelectionAtom,
  recallSelectionAtom,
  rememberedSelectionAtom,
} from '@/store/atoms/selection'
import type { Icon } from '@/types/shapes'

import { createProjectCommand } from './createCommand'

export const addIconCommand = createProjectCommand((get, set) => {
  const activeIcon = get(activeIconAtom)
  const project = get(projectAtom)
  const newIcon: Icon = {
    id: newId(),
    name: `Icon ${String(project.nextIconNumber)}`,
    viewBox: [...activeIcon.viewBox],
    shapes: [],
  }

  set(projectAtom, (draft) => {
    draft.icons.push(newIcon)
    draft.activeIconId = newIcon.id
    draft.nextIconNumber = draft.nextIconNumber + 1
  })
  set(forgetSelectionAtom, newIcon.id)
})

export const renameIconCommand = createProjectCommand<{ iconId: string; name: string }>(
  (get, set, { iconId, name }) => {
    const project = get(projectAtom)
    const before = project.icons.find((i) => i.id === iconId)
    if (!before || before.name === name) return

    set(projectAtom, (draft) => {
      const target = draft.icons.find((i) => i.id === iconId)
      if (target) target.name = name
    })

    const after = get(projectAtom).icons.find((i) => i.id === iconId) ?? before
    const selection = get(rememberedSelectionAtom)(iconId)
    set(pushHistoryEntryAtom, iconId, {
      label: 'Rename icon',
      before,
      after,
      selectionBefore: selection,
      selectionAfter: selection,
    })
  },
)

export const switchIconCommand = createProjectCommand<string>((get, set, targetIconId) => {
  const project = get(projectAtom)
  if (project.activeIconId === targetIconId) return
  const target = project.icons.find((i) => i.id === targetIconId)
  if (!target) return

  set(projectAtom, (draft) => {
    draft.activeIconId = targetIconId
  })
  set(recallSelectionAtom, target)
})

export const deleteIconCommand = createProjectCommand<string>((get, set, targetIconId) => {
  const project = get(projectAtom)
  if (project.icons.length <= 1) return
  const idx = project.icons.findIndex((i) => i.id === targetIconId)
  if (idx === -1) return

  const target = project.icons[idx]
  const successor =
    project.activeIconId === targetIconId ? project.icons[idx > 0 ? idx - 1 : idx + 1] : undefined

  set(projectAtom, (draft) => {
    draft.icons.splice(idx, 1)
    if (successor) draft.activeIconId = successor.id
  })
  if (successor) set(recallSelectionAtom, successor)
  set(forgetSelectionAtom, targetIconId)
  set(discardHistoryAtom, targetIconId)

  for (const shape of target.shapes) {
    shapeAtom.remove(shape.id)
  }
})
