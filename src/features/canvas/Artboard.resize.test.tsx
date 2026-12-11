import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import { resizeDraftAtom } from '@/store/atoms/gestures/resize'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { mockCapture, pressKey, renderArtboard, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2: client (24, 24) is viewBox (12, 12).
// Today the handle's hit circle owns the press and listens on window for the rest,
// so later pointer events fire on the handle and bubble to window.

const a = makeRect({ id: 'a', x: 4, y: 4, width: 8, height: 8, fill: '#000000' })
const b = makeRect({ id: 'b', x: 16, y: 16, width: 4, height: 4, fill: '#000000' })
const shapes: Shape[] = [a, b]

const SE: [number, number] = [24, 24]
const E: [number, number] = [24, 16]
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

function setup(selection: string[] = ['a']) {
  return renderArtboard((store) => {
    store.set(activeIconAtom, makeIcon(shapes))
    switchTool(store, 'select')
    seedSelection(store, selection)
  })
}

type Harness = ReturnType<typeof setup>

function hitArea(h: Harness, pos: string) {
  const el = h.container.querySelector(`[data-handle-hit="${pos}"]`)
  if (!el) throw new Error(`handle ${pos} not rendered`)
  return el
}

function handle(h: Harness, pos: string) {
  const el = hitArea(h, pos)
  const capture = mockCapture(el)
  return {
    el,
    capture,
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

function geometry(h: Harness, id = 'a') {
  const shape = h.store.get(activeIconAtom).shapes.find((s) => s.id === id)
  if (!shape) throw new Error(`shape ${id} missing`)
  return [shape.x, shape.y, shape.width, shape.height]
}

function draft(h: Harness, id = 'a') {
  const rect = h.store.get(resizeDraftAtom)?.[id]
  return rect ? [rect.x, rect.y, rect.width, rect.height] : null
}

describe('Artboard: the resize handles', () => {
  it('S-30: a selection bbox shows 8 handles with a hit area twice the visual radius', () => {
    const h = setup()

    const visible = [...h.container.querySelectorAll('[data-handle]')]
    const hits = [...h.container.querySelectorAll('[data-handle-hit]')]

    expect(visible.map((el) => el.getAttribute('data-handle'))).toEqual(HANDLES)
    expect(hits.map((el) => el.getAttribute('data-handle-hit'))).toEqual(HANDLES)
    for (const [i, el] of hits.entries()) {
      expect(Number(el.getAttribute('r'))).toBe(2 * Number(visible[i]?.getAttribute('r')))
      expect(el).toHaveAttribute('pointer-events', 'auto')
    }
    expect(visible[0]).toHaveAttribute('pointer-events', 'none')
  })

  it('S-30: the handles keep a constant screen size whatever the viewBox', () => {
    const radius = (viewBox: [number, number, number, number]) => {
      const h = renderArtboard((store) => {
        store.set(activeIconAtom, makeIcon(shapes, { viewBox }))
        switchTool(store, 'select')
        seedSelection(store, ['a'])
      })
      const r = Number(h.container.querySelector('[data-handle="se"]')?.getAttribute('r'))
      h.unmount()
      return r
    }

    expect(radius([0, 0, 48, 48])).toBe(2 * radius([0, 0, 24, 24]))
  })

  it('S-30: the handles surround the union bbox of a multi-selection', () => {
    const h = setup(['a', 'b'])

    const at = (pos: string) => {
      const el = h.container.querySelector(`[data-handle="${pos}"]`)
      return [Number(el?.getAttribute('cx')), Number(el?.getAttribute('cy'))]
    }

    expect(at('nw')).toEqual([4, 4])
    expect(at('se')).toEqual([20, 20])
    expect(at('e')).toEqual([20, 12])
  })

  it('S-30: no selection shows no handles', () => {
    const h = setup([])

    expect(h.container.querySelectorAll('[data-handle-hit]')).toHaveLength(0)
  })

  it('S-30: the handles go inert during a move', () => {
    const h = setup()
    const shape = h.shapeElements().at(0)
    if (!shape) throw new Error('shape not rendered')

    h.fire(shape, 'pointerdown', [16, 16])
    h.fire(shape, 'pointermove', [26, 16])
    h.frames.flush()

    expect(hitArea(h, 'se')).toHaveAttribute('pointer-events', 'none')

    h.fire(shape, 'pointerup', [26, 16], { buttons: 0 })

    expect(hitArea(h, 'se')).toHaveAttribute('pointer-events', 'auto')
  })

  it('S-30: the handles go inert during a marquee', () => {
    const h = setup()

    h.down([2, 40])
    h.move([30, 46])
    h.frames.flush()

    expect(hitArea(h, 'se')).toHaveAttribute('pointer-events', 'none')
  })

  it('S-30: the press on a handle captures the pointer on the handle, not the Artboard', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)

    expect(se.capture.setCapture).toHaveBeenCalledWith(1)
    expect(h.capture.setCapture).not.toHaveBeenCalled()
  })
})

describe('Artboard: the resize threshold', () => {
  // Change (§5.10, O6): the target starts a resize past about 5 screen px.
  it('S-31: the first move resizes today, even below 5 screen px', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)

    expect(h.store.get(resizeDraftAtom)).toBeNull()

    se.move([26, 24])

    expect(draft(h)).toEqual([4, 4, 9, 8])
    expect(h.store.get(canUndoAtom)).toBe(false)

    se.up([26, 24])

    expect(h.store.get(resizeDraftAtom)).toBeNull()
    expect(geometry(h)).toEqual([4, 4, 9, 8])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-31: a release without a move commits nothing', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.up(SE)

    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard: resizing', () => {
  it('S-32: a corner drag anchors on the opposite corner', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])

    expect(draft(h)).toEqual([4, 4, 12, 10])
    expect(h.container.querySelector('[data-handle="se"]')).toHaveAttribute('cx', '16')
  })

  it('S-32: an edge drag anchors on the opposite edge and scales one axis', () => {
    const h = setup()
    const w = handle(h, 'w')

    w.down([8, 16])
    w.move([4, 30])

    expect(draft(h)).toEqual([2, 4, 10, 8])
  })

  it('S-32: Alt anchors on the bbox centre', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([28, 28], { altKey: true })

    expect(draft(h)).toEqual([2, 2, 12, 12])
  })

  it('S-32: Shift on a corner locks the aspect ratio', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 26], { shiftKey: true })

    expect(draft(h)).toEqual([4, 4, 12, 12])
  })

  it('S-32: Shift on an edge does not lock the aspect ratio', () => {
    const h = setup()
    const e = handle(h, 'e')

    e.down(E)
    e.move([32, 16], { shiftKey: true })

    expect(draft(h)).toEqual([4, 4, 12, 8])
  })

  it('S-32: a modifier change takes effect on the next pointer frame only', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 26])
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true }))
    })

    expect(draft(h)).toEqual([4, 4, 12, 9])

    se.move([32, 26], { shiftKey: true })

    expect(draft(h)).toEqual([4, 4, 12, 12])

    se.move([32, 26])

    expect(draft(h)).toEqual([4, 4, 12, 9])
  })

  it('S-32: a multi-selection scales every shape around the shared anchor', () => {
    const h = setup(['a', 'b'])
    const se = handle(h, 'se')

    se.down([40, 40])
    se.move([72, 72])

    expect(draft(h, 'a')).toEqual([4, 4, 16, 16])
    expect(draft(h, 'b')).toEqual([28, 28, 8, 8])
  })

  it('S-33: the up commits one resize at the exact release point', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    h.fire(se.el, 'pointermove', [40, 40])
    se.up([40, 40])

    expect(h.store.get(resizeDraftAtom)).toBeNull()
    expect(geometry(h)).toEqual([4, 4, 16, 16])
    expect(geometry(h, 'b')).toEqual([16, 16, 4, 4])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).icon.shapes).toEqual(shapes)
  })

  it('S-33: a resize back to the start geometry writes no entry', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    se.move(SE)
    se.up(SE)

    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-33: a multi-selection resize commits as one entry', () => {
    const h = setup(['a', 'b'])
    const se = handle(h, 'se')

    se.down([40, 40])
    se.move([72, 72])
    se.up([72, 72])

    expect(geometry(h, 'a')).toEqual([4, 4, 16, 16])
    expect(geometry(h, 'b')).toEqual([28, 28, 8, 8])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: cancelling a resize', () => {
  it('S-34: Escape drops the draft, keeps the selection, and ignores later moves and the up', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    pressKey('Escape')

    expect(h.store.get(resizeDraftAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    se.move([40, 40])

    expect(h.store.get(resizeDraftAtom)).toBeNull()

    se.up([40, 40])

    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-34: pointercancel drops the draft and ignores the up', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    se.cancel()

    expect(h.store.get(resizeDraftAtom)).toBeNull()

    se.move([40, 40])
    se.up([40, 40])

    expect(h.store.get(resizeDraftAtom)).toBeNull()
    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-34: a second pointer is ignored', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    h.fire(se.el, 'pointermove', [60, 60], { pointerId: 2 })
    h.frames.flush()
    h.fire(se.el, 'pointerup', [60, 60], { pointerId: 2, buttons: 0 })

    expect(draft(h)).toEqual([4, 4, 12, 10])

    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  // Change (§5.10): blur, a hidden tab and a tool switch cancel the resize in the target.
  it('S-34: window blur during a resize keeps it today, and the up commits', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })

    expect(draft(h)).toEqual([4, 4, 12, 10])

    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-34: a hidden tab during a resize keeps it today, and the up commits', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    setVisibility('hidden')

    expect(draft(h)).toEqual([4, 4, 12, 10])

    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-34: a tool switch during a resize keeps it today, and the up commits', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.move([32, 28])
    act(() => {
      switchTool(h.store, 'rect')
    })

    expect(draft(h)).toEqual([4, 4, 12, 10])

    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: cancelling a pressed handle below the threshold', () => {
  // Change (§5.10): the target cancels the press, keeps the selection, and ignores the rest.
  it('S-36: Escape with a handle pressed clears the selection today, which unmounts the handles and drops the press', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    pressKey('Escape')

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(h.container.querySelectorAll('[data-handle-hit]')).toHaveLength(0)

    h.move([32, 28])
    h.frames.flush()

    expect(h.store.get(resizeDraftAtom)).toBeNull()

    h.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-36: pointercancel with a handle pressed commits nothing, and ignores later moves and the up', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    se.cancel()
    se.move([32, 28])

    expect(h.store.get(resizeDraftAtom)).toBeNull()

    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 8, 8])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-36: window blur with a handle pressed keeps the press today, and a later drag resizes', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    se.move([32, 28])
    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-36: a hidden tab with a handle pressed keeps the press today, and a later drag resizes', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)
    setVisibility('hidden')
    se.move([32, 28])
    se.up([32, 28])

    expect(geometry(h)).toEqual([4, 4, 12, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })
})

describe('Artboard: the cursor with Select', () => {
  const RESIZE_CURSORS: Record<string, string> = {
    nw: 'nwse-resize',
    n: 'ns-resize',
    ne: 'nesw-resize',
    e: 'ew-resize',
    se: 'nwse-resize',
    s: 'ns-resize',
    sw: 'nesw-resize',
    w: 'ew-resize',
  }

  function hasCursorClass(el: Element) {
    return [...el.classList].some((c) => c.startsWith('cursor-'))
  }

  it('S-37: the Artboard and the shapes keep the default cursor', () => {
    const h = setup()

    expect(hasCursorClass(h.artboard)).toBe(false)
    for (const el of h.shapeElements()) {
      expect(el.closest('g')?.getAttribute('style') ?? '').not.toContain('cursor')
      expect(el.getAttribute('style') ?? '').not.toContain('cursor')
    }
  })

  it("S-37: each handle's hit area carries its resize cursor in CSS", () => {
    const h = setup()

    for (const pos of HANDLES) {
      expect((hitArea(h, pos) as SVGElement).style.cursor).toBe(RESIZE_CURSORS[pos])
    }
  })

  // Today the handle holds the pointer capture, so its own CSS cursor shows while
  // pressed and resizing. The target sets it on the Artboard from cursor(state).
  it('S-37: with a handle pressed and while resizing, the Artboard keeps the default cursor today', () => {
    const h = setup()
    const se = handle(h, 'se')

    se.down(SE)

    expect(hasCursorClass(h.artboard)).toBe(false)
    expect(h.artboard.style.cursor).toBe('default')

    se.move([32, 28])

    expect(hasCursorClass(h.artboard)).toBe(false)
    expect(h.artboard.style.cursor).toBe('default')
    expect((hitArea(h, 'se') as SVGElement).style.cursor).toBe('nwse-resize')
  })

  it('S-37: the Artboard keeps the default cursor while moving', () => {
    const h = setup()
    const shape = h.shapeElements().at(0)
    if (!shape) throw new Error('shape not rendered')

    h.fire(shape, 'pointerdown', [16, 16])
    h.fire(shape, 'pointermove', [26, 16])
    h.frames.flush()

    expect(hasCursorClass(h.artboard)).toBe(false)
    expect(h.artboard.style.cursor).toBe('default')
  })
})
