import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { toggleShapeVisibilityCommand } from '@/store/commands/toggleShapeVisibility'
import { mockScreenCTM, pressKey, renderArtboard, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { marqueeGestureAtom, moveDraftAtom } from '@/test/gestureViews'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2: client (20, 20) is viewBox (10, 10).
// Pointer events fire on the shape element, the target a browser would hit; the
// dispatcher takes them in the capture phase on the Artboard.

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4, fill: '#000000' })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4, fill: '#000000' })
const c = makeRect({ id: 'c', x: 16, y: 0, width: 4, height: 4, fill: '#000000' })
const shapes: Shape[] = [a, b, c]

const ON_B: [number, number] = [24, 24]

function setup(selection: string[] = [], icon: Shape[] = shapes) {
  return renderArtboard((store) => {
    store.set(activeIconAtom, makeIcon(icon))
    store.set(snapToPixelGridAtom, false)
    switchTool(store, 'select')
    seedSelection(store, selection)
  })
}

type Harness = ReturnType<typeof setup>

function shapeElement(h: Harness, id: string) {
  const visible = h.store.get(activeIconAtom).shapes.filter((s) => s.visible)
  const el = h.shapeElements().at(visible.findIndex((s) => s.id === id))
  if (!el) throw new Error(`shape ${id} not rendered`)
  return el
}

function positions(h: Harness) {
  return h.store.get(activeIconAtom).shapes.map((s) => [s.x, s.y])
}

function translation(h: Harness, id: string) {
  return shapeElement(h, id).parentElement?.getAttribute('transform') ?? null
}

function pointer(h: Harness, id: string) {
  const el = shapeElement(h, id)
  return {
    down: (at: [number, number], init: Record<string, unknown> = {}) =>
      h.fire(el, 'pointerdown', at, init),
    move: (at: [number, number], init: Record<string, unknown> = {}) => {
      h.fire(el, 'pointermove', at, init)
      h.frames.flush()
    },
    up: (at: [number, number], init: Record<string, unknown> = {}) =>
      h.fire(el, 'pointerup', at, { buttons: 0, ...init }),
    cancel: () => h.fire(el, 'pointercancel', [0, 0], { buttons: 0 }),
  }
}

describe('Artboard: clicking a shape', () => {
  it('S-10: a click on an unselected shape selects it on the up', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([25, 25])

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    p.up([25, 25])

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(positions(h)).toEqual([
      [0, 0],
      [10, 10],
      [16, 0],
    ])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-10: the dispatcher captures the press on the Artboard and starts no marquee', () => {
    const h = setup()
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])

    expect(h.capture.setCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(h.store.get(moveDraftAtom)).toMatchObject({ ids: ['b'] })
  })

  it('S-11: a click on the only selected shape writes no entry', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-11: a click on one shape of a multi-selection selects only that shape', () => {
    const h = setup(['a', 'b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-12: Shift-click adds an unselected shape on the up', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    p.up(ON_B, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-12: Shift-click removes a selected shape', () => {
    const h = setup(['a', 'b'])
    const p = pointer(h, 'b')

    p.down(ON_B, { shiftKey: true })
    p.up(ON_B, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-12: Shift-click on the only selected shape leaves the selection empty', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B, { shiftKey: true })
    p.up(ON_B, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: moving shapes', () => {
  it('S-13: a drag on a shape of a multi-selection moves the whole selection', () => {
    const h = setup(['a', 'b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 34])

    expect(h.store.get(moveDraftAtom)).toMatchObject({ ids: ['a', 'b'], dx: 10, dy: 5 })
    expect(translation(h, 'a')).toBe('translate(10 5)')
    expect(translation(h, 'b')).toBe('translate(10 5)')
    expect(translation(h, 'c')).toBeNull()
    expect(h.store.get(canUndoAtom)).toBe(false)

    p.up([44, 34])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(positions(h)).toEqual([
      [10, 5],
      [20, 15],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).icon.shapes).toEqual(shapes)
  })

  it('S-14: a drag on an unselected shape shows it selected and moves it, committing on the up', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(h.store.get(moveDraftAtom)).toMatchObject({ ids: ['b'], dx: 10, dy: 0 })
    expect(translation(h, 'a')).toBeNull()
    expect(translation(h, 'b')).toBe('translate(10 0)')
    expect(h.store.get(canUndoAtom)).toBe(false)

    p.up([44, 24])

    expect(positions(h)).toEqual([
      [0, 0],
      [20, 10],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store)).toMatchObject({ selection: ['a'] })
    expect(peekUndo(h.store).icon.shapes).toEqual(shapes)
  })

  it('S-14: with Shift, the pending selection toggles the shape in and moves the selection', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B, { shiftKey: true })
    p.move([44, 24], { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(h.store.get(moveDraftAtom)).toMatchObject({ ids: ['a', 'b'] })
    expect(h.store.get(canUndoAtom)).toBe(false)

    p.up([44, 24], { shiftKey: true })

    expect(positions(h)).toEqual([
      [10, 0],
      [20, 10],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-14: moves below the threshold show no move draft', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([26, 25])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('S-17: Shift locks the move to the dominant axis since the origin', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 30], { shiftKey: true })

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 10, dy: 0 })

    p.move([30, 44], { shiftKey: true })

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 0, dy: 10 })
  })

  it('S-17: releasing Shift frees the move on the next pointer frame', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 30], { shiftKey: true })
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift' }))
    })

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 10, dy: 0 })

    p.move([44, 30])

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 10, dy: 3 })
  })

  it('S-17: pressing Shift without pointer motion changes nothing', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 30])
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true }))
    })
    h.frames.flush()

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 10, dy: 3 })

    p.move([44, 30], { shiftKey: true })

    expect(h.store.get(moveDraftAtom)).toMatchObject({ dx: 10, dy: 0 })
  })

  it('S-17: the up commits the axis-locked delta when Shift is held', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 30], { shiftKey: true })
    p.up([44, 30], { shiftKey: true })

    expect(positions(h)[1]).toEqual([20, 10])
  })

  it('S-18: a move commits the exact release point, not the last frame', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    h.fire(shapeElement(h, 'b'), 'pointermove', [64, 24])
    p.up([64, 24])

    expect(positions(h)[1]).toEqual([30, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-18: a move of the selection back to its origin writes no entry', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    p.up(ON_B)

    expect(positions(h)).toEqual([
      [0, 0],
      [10, 10],
      [16, 0],
    ])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-18: a select-and-move back to its origin commits a pure selection step', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    p.up(ON_B)

    expect(positions(h)).toEqual([
      [0, 0],
      [10, 10],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store)).toMatchObject({ selection: ['a'] })
  })

  it('S-18: the move quantizes to 0.01', () => {
    const h = setup(['b'])
    mockScreenCTM(h.svg, 3)
    const p = pointer(h, 'b')

    p.down([30, 30])
    p.move([40, 30])
    p.up([40, 30])

    expect(positions(h)[1]).toEqual([13.33, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: a pressed shape that stops being selectable', () => {
  it('S-15: deleted during the press, a drag moves nothing and the up commits nothing', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    pressKey('Delete')

    expect(h.store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a', 'c'])

    // The shape's <g> is gone, so later events land on the Artboard.
    h.move([44, 24])
    h.frames.flush()
    h.up([44, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-15: hidden during the press, the up commits nothing', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    act(() => {
      h.store.set(toggleShapeVisibilityCommand, { id: 'b' })
    })
    h.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  // No command locks a shape yet, so the test writes the icon directly.
  function lockB(h: Harness) {
    act(() => {
      h.store.set(activeIconAtom, makeIcon([a, { ...b, locked: true }, c]))
    })
  }

  it('S-15: locked during the press, a drag past the threshold moves nothing', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    lockB(h)
    p.move([44, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    p.move([64, 24])
    p.up([64, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes[1]).toMatchObject({ x: 10, y: 10 })
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-15: locked during the press, a release below the threshold commits nothing', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    lockB(h)
    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard: a press on a shape while nudging', () => {
  // Change (§5.10, K-12): the target ignores the down entirely while nudging.
  it('S-16: the drag does not move and the freeze swallows the click today', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    })
    p.down(ON_B)
    p.move([44, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()

    p.up([44, 24])

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }))
    })

    expect(positions(h)).toEqual([
      [1, 0],
      [10, 10],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: cancelling a press or a move on a shape', () => {
  it('S-19: Escape during a select-and-move drops the draft and commits the pending selection', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    pressKey('Escape')

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(translation(h, 'b')).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])

    p.move([64, 24])
    p.up([64, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(positions(h)).toEqual([
      [0, 0],
      [10, 10],
      [16, 0],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-19: Escape during a move of the selection commits nothing', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    pressKey('Escape')
    p.move([64, 24])
    p.up([64, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(positions(h)[1]).toEqual([10, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Flipped (§5.10): Escape cancels the press and commits its pending selection.
  it('S-19: Escape below the threshold commits the pending selection, and the up is ignored', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    pressKey('Escape')

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])

    p.move([64, 24])
    p.up([64, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(positions(h)[1]).toEqual([10, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-19: Escape below the threshold on a selected shape keeps the selection', () => {
    const h = setup(['a', 'b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    pressKey('Escape')
    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-20: pointercancel during a select-and-move commits the pending selection only', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    p.cancel()

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])

    p.move([64, 24])
    p.up([64, 24])

    expect(positions(h)[1]).toEqual([10, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-20: pointercancel during a move of the selection commits nothing', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    p.cancel()
    p.up([44, 24])

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(positions(h)[1]).toEqual([10, 10])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Flipped (§5.5): a cancel below the threshold commits the pending selection too.
  it('S-20: pointercancel below the threshold commits the pending selection, and the up is ignored', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.cancel()
    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  // Flipped (§5.10): blur, a hidden tab and a tool switch cancel the move.
  const cancelSources = [
    [
      'window blur',
      () => {
        act(() => {
          window.dispatchEvent(new Event('blur'))
        })
      },
    ],
    [
      'a hidden tab',
      () => {
        setVisibility('hidden')
      },
    ],
  ] as const

  it.each(cancelSources)(
    'S-20: %s during a select-and-move drops the draft and commits the pending selection',
    (_name, fire) => {
      const h = setup(['a'])
      const p = pointer(h, 'b')

      p.down(ON_B)
      p.move([44, 24])
      fire()

      expect(h.store.get(moveDraftAtom)).toBeNull()
      expect(translation(h, 'b')).toBeNull()

      p.move([64, 24])
      p.up([64, 24])

      expect(positions(h)[1]).toEqual([10, 10])
      expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
      expect(countUndoSteps(h.store)).toBe(1)
      expect(peekUndo(h.store).selection).toEqual(['a'])
    },
  )

  it.each(cancelSources)(
    'S-20: %s during a press commits the pending selection, and the up is ignored',
    (_name, fire) => {
      const h = setup(['a'])
      const p = pointer(h, 'b')

      p.down(ON_B)
      fire()
      p.move([44, 24])
      p.up([44, 24])

      expect(positions(h)[1]).toEqual([10, 10])
      expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
      expect(countUndoSteps(h.store)).toBe(1)
    },
  )

  it('S-20: window blur during a move of the selection commits nothing', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    p.up([44, 24])

    expect(positions(h)[1]).toEqual([10, 10])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-20, K-13: a tool switch during a move cancels it, commits the pending selection, then switches', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    act(() => {
      switchTool(h.store, 'rect')
    })

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')

    p.move([64, 24])
    p.up([64, 24])

    expect(positions(h)[1]).toEqual([10, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: a second pointer during a press or a move on a shape', () => {
  // Flipped (§5.10, G-06): a second pointerId is ignored until the first one ends.
  it('G-06: a second pointer neither restarts nor ends the move', () => {
    const h = setup(['b'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    p.move([44, 24])
    h.fire(shapeElement(h, 'a'), 'pointerdown', [2, 2], { pointerId: 2 })
    h.fire(shapeElement(h, 'a'), 'pointerup', [2, 2], { pointerId: 2, buttons: 0 })

    expect(h.store.get(moveDraftAtom)).toMatchObject({ ids: ['b'], dx: 10, dy: 0 })
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])

    p.up([44, 24])

    expect(positions(h)).toEqual([
      [0, 0],
      [20, 10],
      [16, 0],
    ])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('G-06: a second pointer during a press below the threshold does not click', () => {
    const h = setup(['a'])
    const p = pointer(h, 'b')

    p.down(ON_B)
    h.fire(shapeElement(h, 'c'), 'pointerdown', [34, 2], { pointerId: 2 })
    h.fire(shapeElement(h, 'c'), 'pointerup', [34, 2], { pointerId: 2, buttons: 0 })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    p.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: a press on a locked shape', () => {
  const lockedOverB = makeRect({
    id: 'lockedOverB',
    x: 10,
    y: 10,
    width: 4,
    height: 4,
    locked: true,
  })
  const lockedAlone = makeRect({
    id: 'lockedAlone',
    x: 16,
    y: 16,
    width: 4,
    height: 4,
    locked: true,
  })

  // Flipped (§5.10, O5): a locked shape renders pointer-events="none", so a browser
  // hits what lies below it. jsdom does no hit-testing, so these tests check the
  // attribute and fire on the element a browser would hit.
  it('S-21: a locked shape renders pointer-events="none", a selectable one does not', () => {
    const h = setup(['a'], [a, b, lockedOverB, lockedAlone])

    expect(shapeElement(h, 'lockedOverB').parentElement).toHaveAttribute('pointer-events', 'none')
    expect(shapeElement(h, 'lockedAlone').parentElement).toHaveAttribute('pointer-events', 'none')
    expect(shapeElement(h, 'b').parentElement).not.toHaveAttribute('pointer-events')
  })

  it('S-21: a click on a locked shape over another shape selects the shape below', () => {
    const h = setup(['a'], [a, b, lockedOverB, lockedAlone])
    const below = pointer(h, 'b')

    below.down(ON_B)
    below.up(ON_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-21: a drag on a locked shape over another shape moves the shape below, not the locked one', () => {
    const h = setup(['a'], [a, b, lockedOverB, lockedAlone])
    const below = pointer(h, 'b')

    below.down(ON_B)
    below.move([44, 24])
    below.up([44, 24])

    expect(positions(h)).toEqual([
      [0, 0],
      [20, 10],
      [10, 10],
      [16, 16],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-21: a press on a locked shape over empty canvas acts as empty canvas', () => {
    const h = setup(['a'], [a, b, lockedOverB, lockedAlone])

    h.fire(h.svg, 'pointerdown', [36, 36])
    h.fire(h.svg, 'pointermove', [60, 60])
    h.frames.flush()

    expect(h.store.get(marqueeGestureAtom)).not.toBeNull()

    h.fire(h.svg, 'pointerup', [60, 60], { buttons: 0 })

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-21: a click on a locked shape over empty canvas clears the selection', () => {
    const h = setup(['a'], [a, b, lockedOverB, lockedAlone])

    h.fire(h.svg, 'pointerdown', [36, 36])
    h.fire(h.svg, 'pointerup', [36, 36], { buttons: 0 })

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})
