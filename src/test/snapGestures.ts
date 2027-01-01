import { createStore } from 'jotai'

import { switchTool } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'
import { quantizeRect } from '@/lib/geometry/quantize'
import type { Rect } from '@/lib/geometry/rect'
import { bboxOf } from '@/lib/svg/bbox'
import { quantize } from '@/lib/util/number'
import { renderedShapeAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import type { Shape } from '@/types/shapes'

import { makeIcon } from './fixtures/shapes'
import { drawDraftAtom, geometryOverridesAtom } from './gestureViews'
import { countUndoSteps } from './history'
import { seedSelection } from './seedSelection'
import { drive } from './toolEvents'

export type Point = [number, number]
export type Box = [number, number, number, number]

export function boxOf(rect: Rect | null | undefined): Box | null {
  if (!rect) return null
  const { x, y, width, height } = quantizeRect(rect)
  return [x, y, width, height]
}

function makeSnapStore(shapes: Shape[], snap: boolean) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon(shapes))
  store.set(snapToPixelGridAtom, snap)
  return store
}

export function setupDraw(snap: boolean) {
  const store = makeSnapStore([], snap)
  switchTool(store, rectTool.id)
  return {
    store,
    ...drive(rectTool, store, { oneShot: true }),
    draft: () => boxOf(store.get(drawDraftAtom)),
    committed: () => boxOf(store.get(activeIconAtom).shapes.at(-1)),
  }
}

export function setupSelect(shapes: Shape[], selection: string[], snap: boolean) {
  const store = makeSnapStore(shapes, snap)
  seedSelection(store, selection)
  const tool = drive(selectTool, store)
  const entries = countUndoSteps(store)
  const shapeOf = (id: string): Shape => {
    const shape = store.get(activeIconAtom).shapes.find((s) => s.id === id)
    if (!shape) throw new Error(`no shape ${id}`)
    return shape
  }
  return {
    store,
    tool,
    positionOf: (id: string): Point => [shapeOf(id).x, shapeOf(id).y],
    committedBox: (id: string): Box => {
      const { x, y, width, height } = shapeOf(id)
      return [x, y, width, height]
    },
    drawnPosition: (id: string): Point => {
      const rendered = store.get(renderedShapeAtom(id))
      if (!rendered) throw new Error(`no shape ${id}`)
      const { shape, offset } = rendered
      return [quantize(shape.x + (offset?.dx ?? 0)), quantize(shape.y + (offset?.dy ?? 0))]
    },
    resizedBox: (id: string): Box | null => {
      const override = store.get(geometryOverridesAtom)?.[id]
      return override ? boxOf(bboxOf(override)) : null
    },
    newEntries: () => countUndoSteps(store) - entries,
  }
}
