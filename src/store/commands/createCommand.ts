import { atom } from 'jotai'

import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { liveEditAtom, redoStackAtom, undoStackAtom } from '@/store/atoms/history'
import { closeLiveEditAtom } from '@/store/atoms/live-edit'
import { activeIconAtom, projectAtom } from '@/store/atoms/project'
import { commitSelectionAtom, selectedIdsAtom } from '@/store/atoms/selection'
import type { Icon, Project } from '@/types/shapes'

export type CommandResult = {
  icon?: Icon
  selection?: string[]
}

function activeIconOf(project: Project): Icon {
  const icon = project.icons.find((i) => i.id === project.activeIconId)
  if (!icon) throw new Error(`activeIconId "${project.activeIconId}" not found in project`)
  return icon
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
      const baseIcon = activeIconOf(edit.base)
      const afterIcon = apply(baseIcon, payload, edit.baseSelection).icon ?? baseIcon
      set(projectAtom, edit.base)
      if (afterIcon !== baseIcon) set(activeIconAtom, afterIcon)
      return
    }
    if (edit) set(closeLiveEditAtom, 'commit')

    const beforeProject = get(projectAtom)
    const beforeIcon = get(activeIconAtom)
    const selectionBefore = get(selectedIdsAtom)
    const result = apply(beforeIcon, payload, selectionBefore)

    const afterIcon = result.icon ?? beforeIcon
    const { changed: selChanged, ids: selectionAfter } = result.selection
      ? set(commitSelectionAtom, { ids: result.selection, doc: afterIcon })
      : { changed: false, ids: selectionBefore }

    const iconChanged = afterIcon !== beforeIcon
    if (!iconChanged && !selChanged) return

    if (iconChanged) set(activeIconAtom, afterIcon)

    const afterProject = get(projectAtom)
    set(undoStackAtom, (s) => [
      ...s,
      { label, before: beforeProject, after: afterProject, selectionBefore, selectionAfter },
    ])
    set(redoStackAtom, [])
  })
}

export type ProjectCommandResult = {
  mutate: (draft: Project) => void
  selectionDoc?: Icon
}

export function createProjectCommand<Payload = undefined>(
  label: string,
  apply: (project: Project, payload: Payload) => ProjectCommandResult | undefined,
) {
  return atom(null, (get, set, ...args: undefined extends Payload ? [] : [Payload]) => {
    if (get(isGestureActiveAtom)) return
    set(closeLiveEditAtom, 'commit')

    const beforeProject = get(projectAtom)
    const selectionBefore = get(selectedIdsAtom)
    const [payload] = args as [Payload]
    const result = apply(beforeProject, payload)
    if (!result) return

    set(projectAtom, result.mutate)

    const { ids: selectionAfter } = result.selectionDoc
      ? set(commitSelectionAtom, { ids: [], doc: result.selectionDoc })
      : { ids: selectionBefore }

    const afterProject = get(projectAtom)
    set(undoStackAtom, (s) => [
      ...s,
      { label, before: beforeProject, after: afterProject, selectionBefore, selectionAfter },
    ])
    set(redoStackAtom, [])
  })
}
