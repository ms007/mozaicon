import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'
import { atomFamily } from 'jotai-family'

import { rectEqual } from '@/lib/geometry/rect'
import { bboxOfMany } from '@/lib/svg/bbox'
import type { Icon } from '@/types/shapes'

import { activeGestureAtom } from './gestures/activeGesture'
import { activeIconIdAtom, shapeAtom } from './project'

const EMPTY: string[] = []

const selectionsByIconAtom = atom<ReadonlyMap<string, string[]>>(new Map())

const rememberSelectionAtom = atom(null, (_get, set, iconId: string, ids: string[]) => {
  set(selectionsByIconAtom, (prev) => {
    const next = new Map(prev)
    if (ids.length === 0) next.delete(iconId)
    else next.set(iconId, ids)
    return next
  })
})

const activeSelectionAtom = atom(
  (get) => get(selectionsByIconAtom).get(get(activeIconIdAtom)) ?? EMPTY,
  (get, set, ids: string[]) => {
    set(rememberSelectionAtom, get(activeIconIdAtom), ids)
  },
)

// A select-and-move commits its selection only on pointerup (ADR 0002); until
// then the draft's pending selection is what the user sees as selected.
export const selectedIdsAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  return (
    (gesture?.kind === 'move' ? gesture.draft.selection : undefined) ?? get(activeSelectionAtom)
  )
})

export const rememberedSelectionAtom = atom(
  (get) => (iconId: string) => get(selectionsByIconAtom).get(iconId) ?? EMPTY,
)

export const selectedShapesAtom = atom((get) => {
  const ids = get(selectedIdsAtom)
  return ids.map((id) => get(shapeAtom(id))).filter((s) => s !== undefined)
})

export const hasSelectionAtom = atom((get) => get(selectedIdsAtom).length > 0)

export const isShapeSelectedAtom = atomFamily((id: string) =>
  atom((get) => get(selectedIdsAtom).includes(id)),
)

export const selectionBboxAtom = selectAtom(selectedShapesAtom, bboxOfMany, rectEqual)

const visibleSelectedShapesAtom = atom((get) => {
  return get(selectedShapesAtom).filter((s) => s.visible)
})

export const visibleSelectionBboxAtom = selectAtom(visibleSelectedShapesAtom, bboxOfMany, rectEqual)

export function selectionEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function normalizeSelection(ids: string[], doc: Icon): string[] {
  if (ids.length === 0) return EMPTY
  const wanted = new Set(ids)
  const result: string[] = []
  for (const shape of doc.shapes) {
    if (wanted.delete(shape.id)) {
      result.push(shape.id)
      if (wanted.size === 0) break
    }
  }
  return result.length === 0 ? EMPTY : result
}

// `doc` is passed explicitly (not read via get(activeIconAtom)) so callers can
// normalize against a post-mutation icon before that icon is written to the
// store — needed by add-and-select commands where the new id is not yet in
// activeIconAtom at commit time.
export const commitSelectionAtom = atom(null, (get, set, payload: { ids: string[]; doc: Icon }) => {
  const before = get(activeSelectionAtom)
  const normalized = normalizeSelection(payload.ids, payload.doc)
  const changed = !selectionEqual(normalized, before)
  if (changed) set(activeSelectionAtom, normalized)
  return { changed, ids: normalized }
})

export const restoreSelectionAtom = atom(null, (_get, set, ids: string[]) => {
  set(activeSelectionAtom, ids)
})

export const recallSelectionAtom = atom(null, (get, set, icon: Icon) => {
  const remembered = get(selectionsByIconAtom).get(icon.id) ?? EMPTY
  const normalized = normalizeSelection(remembered, icon)
  if (!selectionEqual(normalized, remembered)) set(rememberSelectionAtom, icon.id, normalized)
})

export const forgetSelectionAtom = atom(null, (get, set, iconId: string) => {
  if (get(selectionsByIconAtom).has(iconId)) set(rememberSelectionAtom, iconId, EMPTY)
})
