import { act } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import { activeToolAtom } from '@/features/canvas/input/activeTool'
import type { ToolId } from '@/features/toolbar/tools/types'
import { drawToolDraftAtom } from '@/store/atoms/gestures/drawTool'
import { moveDraftAtom } from '@/store/atoms/gestures/move'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { styleDefaultsAtom } from '@/store/atoms/style-defaults'
import { pressKey, renderArtboard, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, resetHistory } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2: client (20, 20) is viewBox (10, 10).

const existing = makeRect({ id: 'r1', x: 0, y: 0, width: 4, height: 4, fill: '#ff0000' })

function setup(tool: ToolId = 'rect', shapes: Shape[] = []) {
  return renderArtboard((store) => {
    store.set(activeIconAtom, makeIcon(shapes))
    switchTool(store, tool)
    resetHistory(store)
  })
}

function addedShapes(h: ReturnType<typeof setup>, before: Shape[] = []) {
  return h.store.get(activeIconAtom).shapes.slice(before.length)
}

describe('Artboard: drawing with the Rect tool', () => {
  it('R-01: a down with a non-primary button is ignored', () => {
    const h = setup()

    h.down([20, 20], { button: 2, buttons: 2 })
    h.move([80, 60], { buttons: 2 })
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.capture.setCapture).not.toHaveBeenCalled()

    h.up([80, 60], { button: 2 })

    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('R-02: a drag past the threshold shows a live draft with the commit styles', () => {
    const h = setup()
    h.store.set(styleDefaultsAtom, { fill: '#123456', stroke: '#abcdef', strokeWidth: 2 })

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({
      type: 'rect',
      x: 10,
      y: 10,
      width: 30,
      height: 20,
      fill: '#123456',
      stroke: '#abcdef',
      strokeWidth: 2,
    })
    expect(h.store.get(canUndoAtom)).toBe(false)
  })

  it('R-02: the draft is at least 1 unit wide and high', () => {
    const h = setup()

    h.down([20, 20])
    h.move([20, 60])
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 1, height: 20 })
  })

  it('R-02: moves below the threshold show no draft', () => {
    const h = setup()

    h.down([20, 20])
    h.move([22, 21])
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
  })

  it('R-03: Shift draws a square, re-evaluated on the next pointer frame', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 40], { shiftKey: true })
    h.frames.flush()
    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 30, height: 30 })

    h.move([80, 40])
    h.frames.flush()
    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 30, height: 10 })
  })

  it('R-03: a Shift change without pointer motion does nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 40])
    h.frames.flush()
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true }))
    })
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ width: 30, height: 10 })
  })

  it('R-04: Alt centres the draft on the origin, re-evaluated on the next pointer frame', () => {
    const h = setup()

    h.down([40, 40])
    h.move([60, 50], { altKey: true })
    h.frames.flush()
    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 15, width: 20, height: 10 })

    h.move([60, 50])
    h.frames.flush()
    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 20, y: 20, width: 10, height: 5 })
  })

  it('R-05: click below the threshold draws a 4x4 rect at the click point', () => {
    const h = setup()

    h.down([20, 20])
    h.move([22, 21])
    h.frames.flush()
    h.up([22, 21])

    expect(addedShapes(h)).toEqual([
      expect.objectContaining({ type: 'rect', x: 10, y: 10, width: 4, height: 4 }),
    ])
    expect(h.store.get(drawToolDraftAtom)).toBeNull()
  })

  it('R-06: the up commits exactly one addShape and selects the new shape', () => {
    const h = setup('rect', [existing])

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    h.up([80, 60])

    const added = addedShapes(h, [existing])
    expect(added).toEqual([
      expect.objectContaining({ type: 'rect', x: 10, y: 10, width: 30, height: 20 }),
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual([added[0]?.id])
    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('R-07: a one-shot tool switches back to Select once a draw changed the icon', () => {
    const h = setup()

    h.down([20, 20])
    h.up([20, 20])

    expect(addedShapes(h)).toHaveLength(1)
    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  it('R-08: a one-shot tool stays active when the draw left the icon unchanged', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    h.cancel()
    h.up([80, 60])

    expect(addedShapes(h)).toEqual([])
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('R-09: Escape while drawing drops the draft, commits nothing and keeps the tool', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    pressKey('Escape')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')

    h.move([90, 70])
    h.frames.flush()
    h.up([90, 70])

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
    expect(h.store.get(activeToolAtom)).toBe('rect')

    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  // Changed (§5.10): Escape cancels the press below the threshold and keeps the tool.
  it('R-09: Escape while pressing cancels the press and keeps the tool, a second Escape switches to Select', () => {
    const h = setup()

    h.down([20, 20])
    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('rect')

    h.move([80, 60])
    h.frames.flush()
    h.up([80, 60])

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
    expect(h.store.get(activeToolAtom)).toBe('rect')

    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  it('K-01..K-03: Escape walks the dispatcher ladder one rung per press, with a selection', () => {
    const h = renderArtboard((store) => {
      store.set(activeIconAtom, makeIcon([existing]))
      seedSelection(store, ['r1'])
      switchTool(store, 'rect')
    })

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    pressKey('Escape')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(selectedIdsAtom)).toEqual(['r1'])

    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(h.store.get(selectedIdsAtom)).toEqual(['r1'])

    pressKey('Escape')

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(h.store.get(activeIconAtom).shapes).toEqual([existing])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('R-10: pointercancel while drawing drops the draft and commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    h.cancel()

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)
    expect(addedShapes(h)).toEqual([])
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('R-10: pointercancel while pressing commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.cancel()

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Flipped (§5.10): blur and a hidden tab cancel a pointer gesture.
  it('R-10: window blur while drawing drops the draft and commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('R-10: a hidden tab while drawing drops the draft and commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    setVisibility('hidden')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('R-11: a tool switch while drawing drops the draft and commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    act(() => {
      switchTool(h.store, 'select')
    })

    expect(h.store.get(drawToolDraftAtom)).toBeNull()

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  it('R-11: a tool switch while pressing commits nothing', () => {
    const h = setup()

    h.down([20, 20])
    act(() => {
      switchTool(h.store, 'select')
    })
    h.up([20, 20])

    expect(addedShapes(h)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('R-12: a second pointer while drawing is ignored', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()

    h.down([200, 200], { pointerId: 2 })
    h.move([300, 300], { pointerId: 2 })
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 30, height: 20 })

    h.up([300, 300], { pointerId: 2 })

    expect(addedShapes(h)).toEqual([])
    expect(h.store.get(drawToolDraftAtom)).not.toBeNull()

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([
      expect.objectContaining({ x: 10, y: 10, width: 30, height: 20 }),
    ])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('R-12: a second pointer while pressing is ignored', () => {
    const h = setup()

    h.down([20, 20])
    h.down([200, 200], { pointerId: 2 })
    h.up([200, 200], { pointerId: 2 })

    expect(addedShapes(h)).toEqual([])

    h.up([20, 20])

    expect(addedShapes(h)).toEqual([expect.objectContaining({ x: 10, y: 10, width: 4 })])
  })

  it('R-13: contextmenu on the Artboard is prevented while drawing', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()

    expect(h.fire(h.artboard, 'contextmenu', [80, 60]).defaultPrevented).toBe(true)
  })

  it('R-13: contextmenu on the Artboard is not prevented while no tool is busy', () => {
    const h = setup()

    expect(h.fire(h.artboard, 'contextmenu', [20, 20]).defaultPrevented).toBe(false)
  })

  // Changed (§5.10): prevented while any tool is busy, Select included.
  it('R-13: contextmenu during a marquee is prevented', () => {
    const h = setup('select')

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()

    expect(h.fire(h.artboard, 'contextmenu', [80, 60]).defaultPrevented).toBe(true)
  })

  it('R-13: contextmenu during a press on empty canvas with Select is prevented', () => {
    const h = setup('select')

    h.down([20, 20])

    expect(h.fire(h.artboard, 'contextmenu', [20, 20]).defaultPrevented).toBe(true)

    h.up([20, 20])

    expect(h.fire(h.artboard, 'contextmenu', [20, 20]).defaultPrevented).toBe(false)
  })

  // Changed (§5.10, O1): a press over a shape draws like a press on empty canvas.
  it('R-14: with Rect active, a press on a shape draws', () => {
    const h = setup('rect', [existing])
    const shapeEl = h.shapeElements().at(0)
    if (!shapeEl) throw new Error('shape element not rendered')

    h.fire(shapeEl, 'pointerdown', [4, 4])

    expect(h.capture.setCapture).toHaveBeenCalledWith(1)

    h.fire(shapeEl, 'pointerup', [4, 4], { buttons: 0 })

    const added = addedShapes(h, [existing])
    expect(added).toEqual([
      expect.objectContaining({ type: 'rect', x: 2, y: 2, width: 4, height: 4 }),
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual([added[0]?.id])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('R-14: with Rect active, a drag that starts on a shape draws and moves nothing', () => {
    const h = setup('rect', [existing])
    const shapeEl = h.shapeElements().at(0)
    if (!shapeEl) throw new Error('shape element not rendered')

    h.fire(shapeEl, 'pointerdown', [4, 4])
    h.move([44, 24])
    h.frames.flush()

    expect(h.store.get(moveDraftAtom)).toBeNull()
    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 2, y: 2, width: 20, height: 10 })

    h.up([44, 24])

    expect(h.store.get(activeIconAtom).shapes[0]).toEqual(existing)
    expect(addedShapes(h, [existing])).toEqual([
      expect.objectContaining({ x: 2, y: 2, width: 20, height: 10 }),
    ])
  })
})

describe('Artboard: cross-cutting rules for drawing', () => {
  it('G-07: a press on chrome inside the Artboard gets no capture, no event and no stop', () => {
    const h = setup()
    const chrome = document.createElement('button')
    h.artboard.appendChild(chrome)
    const reachedDocument = vi.fn()
    document.addEventListener('pointerdown', reachedDocument)
    onTestFinished(() => {
      document.removeEventListener('pointerdown', reachedDocument)
      chrome.remove()
    })

    h.fire(chrome, 'pointerdown', [20, 20])
    h.move([80, 60])
    h.frames.flush()
    h.fire(chrome, 'pointerup', [80, 60], { buttons: 0 })

    expect(h.capture.setCapture).not.toHaveBeenCalled()
    expect(reachedDocument).toHaveBeenCalledOnce()
    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(addedShapes(h)).toEqual([])
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('G-03: drag reaches the tool at most once per animation frame', () => {
    const h = setup()

    h.down([20, 20])
    h.move([40, 40])
    h.move([60, 50])

    expect(h.frames.pending()).toBe(1)
    expect(h.store.get(drawToolDraftAtom)).toBeNull()

    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 20, height: 15 })
  })

  it('G-03: the release uses the exact release point, not the last sampled frame', () => {
    const h = setup()

    h.down([20, 20])
    h.move([60, 50])
    h.frames.flush()
    h.move([80, 60])
    h.up([100, 70])

    expect(h.frames.pending()).toBe(0)
    expect(addedShapes(h)).toEqual([
      expect.objectContaining({ x: 10, y: 10, width: 40, height: 25 }),
    ])
  })

  it('G-04: the canvas cursor is the crosshair with Rect active', () => {
    const h = setup()

    expect(h.artboard).toHaveStyle({ cursor: 'crosshair' })
  })

  it('G-04: the canvas has the default cursor with Select active', () => {
    const h = setup('select')

    expect(h.artboard).toHaveStyle({ cursor: 'default' })
  })

  it('G-06: a second pointer does not end or restart a draw', () => {
    const h = setup()

    h.down([20, 20])
    h.move([60, 60])
    h.frames.flush()
    h.down([100, 100], { pointerId: 7 })
    h.move([120, 120], { pointerId: 7 })
    h.up([120, 120], { pointerId: 7 })
    h.move([80, 60])
    h.frames.flush()

    expect(h.store.get(drawToolDraftAtom)).toMatchObject({ x: 10, y: 10, width: 30, height: 20 })
    expect(addedShapes(h)).toEqual([])
  })

  // Changed: the old bridge's pointercancel did not check the pointerId, so a
  // second pointer's cancel ended the draw. The dispatcher filters it (G-06).
  it("G-06: a second pointer's pointercancel does not cancel the draw", () => {
    const h = setup()

    h.down([20, 20])
    h.move([60, 60])
    h.frames.flush()
    h.down([100, 100], { pointerId: 7 })
    h.cancel({ pointerId: 7 })

    expect(h.store.get(drawToolDraftAtom)).not.toBeNull()

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([expect.objectContaining({ width: 30, height: 20 })])
  })

  // Flipped (§5.10): blur and a hidden tab cancel the draw.
  it('G-08: window blur during a draw press cancels it', () => {
    const h = setup()

    h.down([20, 20])
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    h.up([20, 20])

    expect(addedShapes(h)).toEqual([])
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('G-08: a hidden tab during a draw cancels it', () => {
    const h = setup()

    h.down([20, 20])
    h.move([80, 60])
    h.frames.flush()
    setVisibility('hidden')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()

    h.up([80, 60])

    expect(addedShapes(h)).toEqual([])
  })
})
