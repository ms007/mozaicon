import type { Getter } from 'jotai'
import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import {
  type MarqueeDraft,
  marqueeDraftOf,
  marqueeSelection,
} from '@/features/toolbar/tools/marqueeFragment'
import { selectTool } from '@/features/toolbar/tools/select'
import { rectEqual, rectFromPoints } from '@/lib/geometry/rect'
import { bboxOfMany } from '@/lib/svg/bbox'
import type { Shape } from '@/types/shapes'

import { activeIconAtom, shapeAtom } from '../project'
import { selectionEqual } from '../selection'
import type { DisplayContribution } from './activeGesture'
import type { GestureAdapter } from './registry'

export type { MarqueeDraft }

// select → marqueeFragment → selectionCommands → createCommand → this registry
// is an import cycle, so `selectTool` must only be touched inside the read function.
export const marqueeDraftAtom = atom<MarqueeDraft | null>((get) =>
  marqueeDraftOf(get(toolStateAtom(selectTool))),
)

export const marqueeRectAtom = atom((get) => {
  const draft = get(marqueeDraftAtom)
  if (!draft) return null
  return rectFromPoints(draft.startViewBox, draft.current)
})

export const previewSelectedIdsAtom = atom((get) => {
  const draft = get(marqueeDraftAtom)
  if (!draft) return []
  return marqueeSelection(
    get(activeIconAtom).shapes,
    draft.startViewBox,
    draft.current,
    draft.additive,
    draft.baseSelection,
  )
})

export const isMarqueeActiveAtom = atom((get) => get(marqueeDraftAtom) !== null)

const EMPTY_SHAPES: readonly Shape[] = []

const previewSelectedShapesAtom = atom((get) => {
  const ids = get(previewSelectedIdsAtom)
  if (ids.length === 0) return EMPTY_SHAPES
  return ids.map((id) => get(shapeAtom(id))).filter((s) => s !== undefined)
})

export const previewSelectionBboxAtom = selectAtom(previewSelectedShapesAtom, bboxOfMany, rectEqual)

const EMPTY_IDS: string[] = []

const rawHighlightedShapeIdsAtom = atom((get) => {
  const draft = get(marqueeDraftAtom)
  if (!draft) return EMPTY_IDS
  return get(previewSelectedIdsAtom)
})

export const highlightedShapeIdsAtom = selectAtom(
  rawHighlightedShapeIdsAtom,
  (ids) => ids,
  selectionEqual,
)

function marqueeDisplayBbox(draft: MarqueeDraft, get: Getter): DisplayContribution {
  const preview = get(previewSelectionBboxAtom)
  if (preview) return { kind: 'rect', value: preview }
  if (draft.additive) return { kind: 'hide' }
  return { kind: 'passThrough' }
}

export const marqueeAdapter: GestureAdapter<MarqueeDraft> = {
  name: 'marquee',
  draftAtom: marqueeDraftAtom,
  displayBbox: marqueeDisplayBbox,
  // A marquee never mutates the document, it only commits a selection on the
  // up, so it must not block commands (a field's blur commit during it).
  blocksCommands: false,
}
