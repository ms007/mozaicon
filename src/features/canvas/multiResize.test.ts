import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { Hit } from '@/features/canvas/input/events'
import { selectTool } from '@/features/toolbar/tools/select'
import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { fitShapeToBox } from '@/lib/geometry/fitShapeToBox'
import { scaleRect } from '@/lib/geometry/rect'
import type { Vec2 } from '@/lib/geometry/vec2'
import { bboxOf } from '@/lib/svg/bbox'
import { activeIconAtom } from '@/store/atoms/project'
import { selectionBboxAtom } from '@/store/atoms/selection'
import { resizeShapeCommand } from '@/store/commands/resizeShape'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { resizeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps, peekUndo } from '@/test/history'
import { down, dragStart, drive, up } from '@/test/toolEvents'
import type { Icon, RectShape, Shape } from '@/types/shapes'

const r1: RectShape = {
  id: 'r1',
  type: 'rect',
  name: 'Rect 1',
  visible: true,
  locked: false,
  x: 2,
  y: 2,
  width: 4,
  height: 4,
  fill: '#000',
  strokeWidth: 1,
  corners: DEFAULT_CORNERS,
}

const r2: RectShape = {
  id: 'r2',
  type: 'rect',
  name: 'Rect 2',
  visible: true,
  locked: false,
  x: 10,
  y: 10,
  width: 6,
  height: 6,
  fill: '#f00',
  strokeWidth: 2,
  corners: DEFAULT_CORNERS,
}

const twoRectDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [r1, r2],
}

function makeStore(doc: Icon = twoRectDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

const SE: { hit: Hit } = { hit: { kind: 'handle', position: 'se' } }

function computeMultiDraft(shapes: RectShape[], anchor: Vec2, sx: number, sy: number) {
  const draft: Record<string, Shape> = {}
  for (const shape of shapes) {
    draft[shape.id] = fitShapeToBox(shape, scaleRect(bboxOf(shape), anchor, sx, sy))
  }
  return draft
}

describe('Multi-shape resize', () => {
  it('selectionBboxAtom covers the union bbox of both shapes', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1', 'r2'])
    expect(store.get(selectionBboxAtom)).toEqual({ x: 2, y: 2, width: 14, height: 14 })
  })

  it('draft entries cover every selected shape', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1', 'r2'])

    const tool = drive(selectTool, store)
    tool.send(down([16, 16], SE))
    tool.send(dragStart([16, 16], [20, 20], SE))

    const value = store.get(resizeDraftAtom)
    expect(value).not.toBeNull()
    expect(Object.keys(value ?? {})).toEqual(expect.arrayContaining(['r1', 'r2']))
    expect(Object.keys(value ?? {})).toHaveLength(2)
  })

  it('each shape is scaled by the same sx/sy around the same anchor', () => {
    const anchor = { x: 2, y: 2 }
    const sx = 2
    const sy = 2
    const draft = computeMultiDraft([r1, r2], anchor, sx, sy)

    expect(bboxOf(draft.r1)).toEqual({ x: 2, y: 2, width: 8, height: 8 })
    expect(bboxOf(draft.r2)).toEqual({ x: 18, y: 18, width: 12, height: 12 })
  })

  it('commits one resizeShapeCommand for all shapes with a single HistoryEntry', () => {
    const store = makeStore()
    const anchor = { x: 2, y: 2 }
    const draft = computeMultiDraft([r1, r2], anchor, 2, 2)

    store.set(resizeShapeCommand, draft)

    expect(countUndoSteps(store)).toBe(1)
    const before = peekUndo(store).icon
    expect(before.shapes[0]).toMatchObject({ x: r1.x, y: r1.y, width: r1.width, height: r1.height })
    expect(before.shapes[1]).toMatchObject({ x: r2.x, y: r2.y, width: r2.width, height: r2.height })

    const doc = store.get(activeIconAtom)
    expect(doc.shapes[0]).toMatchObject(draft.r1)
    expect(doc.shapes[1]).toMatchObject(draft.r2)
  })

  it('strokeWidth is unchanged on every shape after multi-resize', () => {
    const store = makeStore()
    const anchor = { x: 2, y: 2 }
    const draft = computeMultiDraft([r1, r2], anchor, 2, 2)

    store.set(resizeShapeCommand, draft)

    const doc = store.get(activeIconAtom)
    expect(doc.shapes[0]).toMatchObject({ strokeWidth: 1 })
    expect(doc.shapes[1]).toMatchObject({ strokeWidth: 2 })
  })

  it('undo restores every shape to pre-resize geometry in one step', () => {
    const store = makeStore()
    const beforeDoc = store.get(activeIconAtom)
    const anchor = { x: 2, y: 2 }
    const draft = computeMultiDraft([r1, r2], anchor, 2, 2)

    store.set(resizeShapeCommand, draft)
    expect(store.get(activeIconAtom)).not.toBe(beforeDoc)

    expect(countUndoSteps(store)).toBe(1)
    const before = peekUndo(store).icon

    expect(before.shapes[0]).toMatchObject({
      id: 'r1',
      x: 2,
      y: 2,
      width: 4,
      height: 4,
    })
    expect(before.shapes[1]).toMatchObject({
      id: 'r2',
      x: 10,
      y: 10,
      width: 6,
      height: 6,
    })
  })

  it('draft is cleared to null after commit', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['r1', 'r2'])
    const tool = drive(selectTool, store)

    tool.send(down([16, 16], SE))
    tool.send(dragStart([16, 16], [20, 20], SE))
    expect(store.get(resizeDraftAtom)).not.toBeNull()

    tool.send(up([20, 20], { wasDrag: true }))
    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(store.get(selectionBboxAtom)).toEqual({ x: 2, y: 2, width: 18, height: 18 })
  })
})
