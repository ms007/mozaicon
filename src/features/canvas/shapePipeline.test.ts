import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import type { HandlePosition } from '@/features/canvas/resizeGeometry'
import {
  commitGeometryFieldAtom,
  type GeometryKey,
} from '@/features/properties/commitGeometryField'
import { quantizeRect } from '@/lib/geometry/quantize'
import { type Rect, rectFromPoints } from '@/lib/geometry/rect'
import type { Vec2 } from '@/lib/geometry/vec2'
import { bboxOf } from '@/lib/svg/bbox'
import { displayedSelectionBboxAtom, renderedShapeAtom } from '@/store/atoms/gestures/registry'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { addShapeCommand } from '@/store/commands/addShape'
import { beginLiveEditAtom } from '@/store/commands/liveEdit'
import { makeIcon } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { down, drag, dragStart, driveActive, keyDown, keyUp, up } from '@/test/toolEvents'
import { RectShape, type Shape } from '@/types/shapes'

// A new shape type adds one entry to each record. A fixture needs a size above
// 0 on both axes: a point-based shape cannot scale on a flat one.
const FIXTURES: { [K in Shape['type']]: Extract<Shape, { type: K }> } = {
  rect: {
    id: 'fixture',
    name: 'Fixture',
    visible: true,
    locked: false,
    type: 'rect',
    x: 2.25,
    y: 3.5,
    width: 10,
    height: 6,
    fill: '#112233',
    stroke: '#445566',
    strokeWidth: 2,
    corners: { radii: [1, 2, 1, 0], style: 'smooth', smoothing: 40 },
  },
}

const STRICT_SCHEMAS: Record<Shape['type'], z.ZodType<Shape>> = {
  rect: RectShape.strict(),
}

const TYPED_VALUES: [GeometryKey, number][] = [
  ['x', 7.5],
  ['y', -4],
  ['width', 21],
  ['height', 2.75],
]

// The direction each handle pulls its edges in, 0 on an axis it leaves alone.
const HANDLES: Record<HandlePosition, Vec2> = {
  nw: { x: -1, y: -1 },
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
}

const RESIZES = (Object.keys(HANDLES) as HandlePosition[]).flatMap((handle) =>
  [true, false].flatMap((snap) =>
    (['growing', 'across the anchor'] as const).map((way) => ({ handle, snap, way })),
  ),
)

// Span between the fixed edge and the dragged edge, worked out without scale factors.
function draggedSpan(start: number, size: number, dir: number, by: number, snap: boolean) {
  if (dir === 0) return [start, start + size]
  const [fixed, dragged] = dir > 0 ? [start, start + size] : [start + size, start]
  return [fixed, snap ? Math.round(dragged + by) : dragged + by]
}

function expectShape(shape: Shape | undefined, type: Shape['type'], bbox: Rect) {
  const parsed = STRICT_SCHEMAS[type].safeParse(shape)
  expect(parsed.error, 'matches its schema in strict mode').toBeUndefined()
  expect(shape && bboxOf(shape)).toEqual(bbox)
}

describe.each(Object.values(FIXTURES))('shape pipeline: $type', (fixture) => {
  const { id, type } = fixture
  const box = bboxOf(fixture)

  function setup({ snap = false } = {}) {
    const store = createStore()
    store.set(snapToPixelGridAtom, snap)
    store.set(activeIconAtom, makeIcon([fixture]))
    seedSelection(store, [id])
    const stored = () => store.get(activeIconAtom).shapes[0]
    const expectTranslatedDraft = (dx: number, dy: number) => {
      const rendered = store.get(renderedShapeAtom(id))
      expectShape(rendered?.shape, type, box)
      expect(rendered?.offset).toEqual({ dx, dy })
      expect(store.get(displayedSelectionBboxAtom)).toEqual({
        ...box,
        x: box.x + dx,
        y: box.y + dy,
      })
      expect(stored()).toBe(fixture)
    }
    return { store, stored, expectTranslatedDraft }
  }

  it('has a fixture with a size above 0 on both axes', () => {
    expectShape(fixture, type, box)
    expect(box.width).toBeGreaterThan(0)
    expect(box.height).toBeGreaterThan(0)
  })

  it('creation fills the defaults and keeps the geometry', () => {
    const store = createStore()
    store.set(activeIconAtom, makeIcon())
    store.set(addShapeCommand, {
      ...fixture,
      id: undefined,
      name: undefined,
      visible: undefined,
      locked: undefined,
    })
    expectShape(store.get(activeIconAtom).shapes[0], type, box)
  })

  it('move', () => {
    const { store, stored, expectTranslatedDraft } = setup()
    const moved = { ...box, x: box.x + 3.5, y: box.y - 1.25 }
    const hit = { kind: 'shape', id } as const
    const { send } = driveActive(store, 'select')

    send(down([5, 5], { hit }), dragStart([5, 5], [6, 6], { hit }), drag([8.5, 3.75]))
    expectTranslatedDraft(3.5, -1.25)

    send(up([8.5, 3.75], { wasDrag: true }))
    expectShape(stored(), type, moved)
    expect(countUndoSteps(store)).toBe(1)
  })

  it('nudge', () => {
    const { store, stored, expectTranslatedDraft } = setup()
    const nudged = { ...box, x: box.x + 2 }
    const { send } = driveActive(store, 'select')

    send(keyDown('ArrowRight'), keyDown('ArrowRight', { repeat: true }))
    expectTranslatedDraft(2, 0)

    send(keyUp('ArrowRight'))
    expectShape(stored(), type, nudged)
    expect(countUndoSteps(store)).toBe(1)
  })

  it.each(RESIZES)('resize by $handle, $way, snap $snap', ({ handle, snap, way }) => {
    const { store, stored } = setup({ snap })
    const dir = HANDLES[handle]
    const distance = (size: number) => (way === 'growing' ? 3.3 : -(size + 4.3))
    const by = { x: dir.x * distance(box.width), y: dir.y * distance(box.height) }
    const [x1, x2] = draggedSpan(box.x, box.width, dir.x, by.x, snap)
    const [y1, y2] = draggedSpan(box.y, box.height, dir.y, by.y, snap)
    const resized = quantizeRect(rectFromPoints({ x: x1, y: y1 }, { x: x2, y: y2 }))

    const hit = { kind: 'handle', position: handle } as const
    const end: [number, number] = [5 + by.x, 5 + by.y]
    const { send } = driveActive(store, 'select')
    send(down([5, 5], { hit }), dragStart([5, 5], [6, 6], { hit }), drag(end))

    const rendered = store.get(renderedShapeAtom(id))
    expectShape(rendered?.shape, type, resized)
    expect(rendered?.offset).toBeNull()
    // The union of boxes is not rounded, so it may drift in the last float digits.
    const displayed = store.get(displayedSelectionBboxAtom)
    expect(displayed && quantizeRect(displayed)).toEqual(resized)
    expect(stored()).toBe(fixture)

    send(up(end, { wasDrag: true }))
    expectShape(stored(), type, resized)
    expect(stored()).toEqual(rendered?.shape)
    expect(countUndoSteps(store)).toBe(1)
  })

  it.each(TYPED_VALUES)('%s typed as %d', (field, value) => {
    const { store, stored } = setup()
    store.set(commitGeometryFieldAtom, { field, value })
    expectShape(stored(), type, { ...box, [field]: value })
    expect(countUndoSteps(store)).toBe(1)
  })

  it('a Step Run of W down to 0 and back restores the fixture without a History Entry', () => {
    const { store, stored } = setup()
    const base = store.get(activeIconAtom)
    const end = store.set(beginLiveEditAtom)
    const half = box.width / 2

    for (const value of [half, 0, half]) {
      store.set(commitGeometryFieldAtom, { field: 'width', value })
      expectShape(stored(), type, { ...box, width: value })
    }
    store.set(commitGeometryFieldAtom, { field: 'width', value: box.width })
    end('commit')

    expectShape(stored(), type, box)
    expect(store.get(activeIconAtom)).toBe(base)
    expect(store.get(canUndoAtom)).toBe(false)
  })
})
