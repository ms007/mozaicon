import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'
import { atomFamily } from 'jotai-family'

import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import { resizeDraftOf } from '@/features/toolbar/tools/resizeFragment'
import { selectTool } from '@/features/toolbar/tools/select'
import { type Rect, rectEqual, unionRects } from '@/lib/geometry/rect'

import type { DisplayContribution } from './activeGesture'
import type { GestureAdapter } from './registry'

// select → resizeFragment → resizeShape → createCommand → the registry → this
// module is an import cycle, so `selectTool` must only be touched inside the read function.
export const resizeDraftAtom = atom<Record<string, Rect> | null>((get) =>
  resizeDraftOf(get(toolStateAtom(selectTool))),
)

export const resizeDraftForShapeAtom = atomFamily((id: string) =>
  selectAtom(resizeDraftAtom, (draft) => draft?.[id] ?? null, rectEqual),
)

function resizeDisplayBbox(draft: Record<string, Rect>): DisplayContribution {
  const union = unionRects(Object.values(draft))
  if (!union) return { kind: 'passThrough' }
  return { kind: 'rect', value: union }
}

export const resizeAdapter: GestureAdapter<Record<string, Rect>> = {
  name: 'resize',
  draftAtom: resizeDraftAtom,
  displayBbox: resizeDisplayBbox,
}
