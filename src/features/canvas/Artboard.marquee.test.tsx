import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { PropertiesPanel } from '@/features/properties/PropertiesPanel'
import type { ToolId } from '@/features/toolbar/tools/types'
import { paintPreviewDraftAtom } from '@/store/atoms/gestures/paintPreview'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { pressKey, renderArtboard, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { marqueeGestureAtom } from '@/test/gestureViews'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2: client (20, 20) is viewBox (10, 10).
// h.down fires on the Artboard div, which is empty canvas.

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4, fill: '#000000' })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4, fill: '#000000' })
const hidden = makeRect({ id: 'hidden', x: 16, y: 0, width: 4, height: 4, visible: false })
const locked = makeRect({ id: 'locked', x: 16, y: 6, width: 4, height: 4, locked: true })
const shapes: Shape[] = [a, b, hidden, locked]

const EMPTY: [number, number] = [46, 46]
const ACROSS_A_AND_B: [number, number] = [2, 2]
const ACROSS_B_ONLY: [number, number] = [18, 18]
const ACROSS_NOTHING: [number, number] = [36, 36]

function setup(selection: string[] = [], tool: ToolId = 'select') {
  return renderArtboard((store) => {
    store.set(activeIconAtom, makeIcon(shapes))
    switchTool(store, tool)
    seedSelection(store, selection)
  })
}

type Harness = ReturnType<typeof setup>

function marqueeRect(h: Harness) {
  return h.container.querySelector('[data-testid="marquee-overlay"]')
}

function selectionOverlay(h: Harness) {
  const el = h.container.querySelector('[data-testid="selection-overlay"]')
  if (!el) return null
  return ['x', 'y', 'width', 'height'].map((attr) => Number(el.getAttribute(attr)))
}

function handleHit(h: Harness, pos: string) {
  const el = h.container.querySelector(`[data-handle-hit="${pos}"]`)
  if (!el) throw new Error(`handle ${pos} not rendered`)
  return el
}

function shapeElement(h: Harness, index: number) {
  const el = h.shapeElements().at(index)
  if (!el) throw new Error(`shape ${String(index)} not rendered`)
  return el
}

function drag(h: Harness, to: [number, number], init: Record<string, unknown> = {}) {
  h.down(EMPTY, init)
  h.move(to, init)
  h.frames.flush()
}

describe('Artboard: the marquee', () => {
  it('S-01: a down with the secondary button is ignored', () => {
    const h = setup(['a'])

    h.down(EMPTY, { button: 2, buttons: 2 })
    h.move(ACROSS_A_AND_B, { buttons: 2 })
    h.frames.flush()

    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(marqueeRect(h)).toBeNull()
    expect(h.capture.setCapture).not.toHaveBeenCalled()

    h.up(ACROSS_A_AND_B, { button: 2 })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-01: a down with the middle button is ignored, below the threshold too', () => {
    const h = setup(['a'])

    h.down(EMPTY, { button: 1, buttons: 4 })
    h.up(EMPTY, { button: 1 })

    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-02: a press on empty canvas released below the threshold clears the selection', () => {
    const h = setup(['a', 'b'])

    h.down(EMPTY)
    h.move([45, 45])
    h.frames.flush()
    h.up([45, 45])

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a', 'b'])
  })

  it('S-02: with the selection already empty, the press writes no entry', () => {
    const h = setup([])

    h.down(EMPTY)
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-03: with Shift, a press released below the threshold does nothing', () => {
    const h = setup(['a'])

    h.down(EMPTY, { shiftKey: true })
    h.up(EMPTY, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-04: a drag past the threshold shows the rectangle and highlights the shapes it hits', () => {
    const h = setup()

    drag(h, ACROSS_B_ONLY)

    const rect = marqueeRect(h)
    expect(rect).not.toBeNull()
    expect(['x', 'y', 'width', 'height'].map((k) => Number(rect?.getAttribute(k)))).toEqual([
      9, 9, 14, 14,
    ])
    expect(screen.getByTestId('marquee-highlight-b')).toBeInTheDocument()
    expect(screen.queryByTestId('marquee-highlight-a')).toBeNull()
    expect(screen.queryByTestId('marquee-highlight-locked')).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(h.store.get(canUndoAtom)).toBe(false)
  })

  it('S-04: the rectangle follows the pointer frame by frame', () => {
    const h = setup()

    drag(h, ACROSS_B_ONLY)
    h.move(ACROSS_A_AND_B)
    h.frames.flush()

    expect(screen.getByTestId('marquee-highlight-a')).toBeInTheDocument()
    expect(screen.getByTestId('marquee-highlight-b')).toBeInTheDocument()
  })

  it('S-04: the selection overlay shows the bbox the marquee would commit', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)

    expect(selectionOverlay(h)).toEqual([10, 10, 4, 4])
  })

  it('S-04: a plain marquee that would commit nothing keeps the pre-drag bbox', () => {
    const h = setup(['a'])

    drag(h, ACROSS_NOTHING)

    expect(selectionOverlay(h)).toEqual([0, 0, 4, 4])
  })

  it('S-04: an additive marquee that would commit nothing hides the bbox', () => {
    const h = setup(['b'])

    drag(h, ACROSS_B_ONLY, { shiftKey: true })

    expect(selectionOverlay(h)).toBeNull()
  })

  it('S-04: the handles stay inert during a marquee', () => {
    const h = setup(['a'])

    expect(handleHit(h, 'se')).toHaveAttribute('pointer-events', 'auto')

    drag(h, ACROSS_NOTHING)

    expect(handleHit(h, 'se')).toHaveAttribute('pointer-events', 'none')
  })

  it('S-05: the up selects every selectable shape the rectangle hits at the release point', () => {
    const h = setup()

    drag(h, ACROSS_NOTHING)
    h.move([30, 30])
    h.up(ACROSS_A_AND_B)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(marqueeRect(h)).toBeNull()
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual([])
  })

  it('S-05: a plain marquee replaces the selection', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-05: a plain marquee over no shape commits an empty selection', () => {
    const h = setup(['a'])

    drag(h, ACROSS_NOTHING)
    h.up(ACROSS_NOTHING)

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-06: with Shift at the down, the result is the symmetric difference', () => {
    const h = setup(['a'])

    drag(h, ACROSS_A_AND_B, { shiftKey: true })
    h.up(ACROSS_A_AND_B, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('S-06: Shift released after the down keeps the marquee additive', () => {
    const h = setup(['a'])

    h.down(EMPTY, { shiftKey: true })
    h.move(ACROSS_B_ONLY)
    h.frames.flush()
    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
  })

  it('S-06: Shift pressed after the down does not make the marquee additive', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    h.move(ACROSS_B_ONLY, { shiftKey: true })
    h.frames.flush()
    h.up(ACROSS_B_ONLY, { shiftKey: true })

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
  })

  // Not listed in §5.10: the old bridge wrote the draft at the down, so the
  // rectangle showed below the threshold too. It derives from drag-start now (S-04).
  it('S-04: no rectangle shows below the threshold', () => {
    const h = setup()

    h.down(EMPTY)
    h.move([45, 45])
    h.frames.flush()

    expect(marqueeRect(h)).toBeNull()
    expect(screen.queryByTestId('marquee-highlight-b')).toBeNull()
  })

  // Changed (§5.10, G-06): the marquee ignores a second pointer until the first ends.
  it('G-06: a second pointer does not end or restart a marquee', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    h.down(ACROSS_A_AND_B, { pointerId: 7 })
    h.move(EMPTY, { pointerId: 7 })
    h.frames.flush()
    h.up(EMPTY, { pointerId: 7 })

    expect(marqueeRect(h)).not.toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    h.cancel({ pointerId: 7 })

    expect(marqueeRect(h)).not.toBeNull()

    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('G-06: a second pointer during a press on empty canvas does not clear the selection', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    h.down(ACROSS_B_ONLY, { pointerId: 7 })
    h.up(ACROSS_B_ONLY, { pointerId: 7 })

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])

    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual([])
  })
})

describe('Artboard: the Select tool', () => {
  it('K-04: V switches to Select, and a press on empty canvas then starts a marquee', () => {
    const h = setup(['a'], 'rect')

    pressKey('v')

    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(h.artboard).toHaveStyle({ cursor: 'default' })

    drag(h, ACROSS_B_ONLY)
    expect(marqueeRect(h)).not.toBeNull()
    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(h.store.get(activeIconAtom).shapes).toEqual(shapes)
  })

  it('K-04: V with Ctrl or Meta does nothing', () => {
    const h = setup([], 'rect')

    pressKey('v', { ctrlKey: true })
    pressKey('v', { metaKey: true })

    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('K-04: V while typing in a field does nothing', () => {
    const h = setup([], 'rect')
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      act(() => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }))
      })
      expect(h.store.get(activeToolAtom)).toBe('rect')
    } finally {
      input.remove()
    }
  })
})

describe('Artboard: cancelling the marquee', () => {
  it('S-07: Escape during a marquee drops the rectangle and commits nothing', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    pressKey('Escape')

    expect(marqueeRect(h)).toBeNull()
    expect(h.store.get(marqueeGestureAtom)).toBeNull()
    expect(selectionOverlay(h)).toEqual([0, 0, 4, 4])

    h.move(ACROSS_A_AND_B)
    h.frames.flush()
    h.up(ACROSS_A_AND_B)

    expect(marqueeRect(h)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: Escape during a press on empty canvas keeps the selection', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    pressKey('Escape')
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: pointercancel during a marquee drops the rectangle and commits nothing', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    h.cancel()

    expect(marqueeRect(h)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.move(ACROSS_A_AND_B)
    h.frames.flush()
    h.up(ACROSS_A_AND_B)

    expect(marqueeRect(h)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: pointercancel during a press on empty canvas keeps the selection', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    h.cancel()
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Changed (§5.10): blur, a hidden tab and a tool switch cancel the marquee.
  it('S-07: window blur during a marquee drops the rectangle, and the up commits nothing', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })

    expect(marqueeRect(h)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: window blur during a press on empty canvas keeps the selection, and the up is ignored', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: a hidden tab during a marquee drops the rectangle, and the up commits nothing', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    setVisibility('hidden')

    expect(marqueeRect(h)).toBeNull()

    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: a hidden tab during a press on empty canvas keeps the selection', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    setVisibility('hidden')
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07: a tool switch during a marquee drops the rectangle, and the up commits nothing', () => {
    const h = setup(['a'])

    drag(h, ACROSS_B_ONLY)
    act(() => {
      switchTool(h.store, 'rect')
    })

    expect(marqueeRect(h)).toBeNull()

    h.move(ACROSS_A_AND_B)
    h.frames.flush()
    h.up(ACROSS_A_AND_B)

    expect(marqueeRect(h)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(h.store.get(activeIconAtom).shapes).toEqual(shapes)
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('S-07, K-13: the R hotkey during a press on empty canvas cancels the press, then switches', () => {
    const h = setup(['a'])

    h.down(EMPTY)
    pressKey('r')
    h.up(EMPTY)

    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard: a press on the canvas commits a focused properties field first', () => {
  function setupWithPanel(selection: string[]) {
    return renderArtboard(
      (store) => {
        store.set(activeIconAtom, makeIcon(shapes))
        switchTool(store, 'select')
        seedSelection(store, selection)
      },
      <PropertiesPanel />,
    )
  }

  async function typeWidth(value: string) {
    const field = screen.getByRole('textbox', { name: 'W' })
    await userEvent.clear(field)
    await userEvent.type(field, value)
    return field
  }

  // In a browser the press moves focus after pointerdown, so the field blurs
  // between the canvas down and its up.
  function blur(el: HTMLElement) {
    act(() => {
      el.blur()
    })
  }

  it('S-08: a typed value commits as its own entry before a press on empty canvas clears', async () => {
    const h = setupWithPanel(['a'])
    const field = await typeWidth('8')

    h.down(EMPTY)
    blur(field)
    h.up(EMPTY)

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ width: 8 })
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store)).toMatchObject({ selection: ['a'] })
    expect(peekUndo(h.store).icon.shapes[0]).toMatchObject({ width: 8 })
  })

  it('S-08: a typed value commits as its own entry before a marquee selects', async () => {
    const h = setupWithPanel(['a'])
    const field = await typeWidth('8')

    h.down(EMPTY)
    blur(field)
    h.move(ACROSS_B_ONLY)
    h.frames.flush()
    h.up(ACROSS_B_ONLY)

    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ width: 8 })
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store).selection).toEqual(['a'])
  })

  it('S-08: a typed value commits as its own entry before a press on a shape moves it', async () => {
    const h = setupWithPanel(['a'])
    const field = await typeWidth('8')
    const target = shapeElement(h, 1)

    h.fire(target, 'pointerdown', [24, 24])
    blur(field)
    h.fire(target, 'pointermove', [44, 24])
    h.frames.flush()
    h.fire(target, 'pointerup', [44, 24], { buttons: 0 })

    const [movedA, movedB] = h.store.get(activeIconAtom).shapes
    expect(movedA).toMatchObject({ x: 0, width: 8 })
    expect(movedB).toMatchObject({ x: 20, y: 10 })
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store).selection).toEqual(['a'])
    expect(peekUndo(h.store).icon.shapes.slice(0, 2)).toEqual([{ ...a, width: 8 }, b])
  })

  it('S-08: a typed value commits as its own entry before a press on a handle resizes', async () => {
    const h = setupWithPanel(['a'])
    const field = await typeWidth('8')
    const se = handleHit(h, 'se')

    h.fire(se, 'pointerdown', [8, 8])
    blur(field)
    h.fire(se, 'pointermove', [16, 16])
    h.frames.flush()
    h.fire(se, 'pointerup', [16, 16], { buttons: 0 })

    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ height: 8 })
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store).icon.shapes[0]).toEqual({ ...a, width: 8 })
  })

  it('S-08: the color picker dismiss commits as its own entry before a press on empty canvas clears', async () => {
    const h = setupWithPanel(['a'])
    await openPickerWithTypedHex(h)

    h.down(EMPTY)

    expect(screen.queryByRole('textbox', { name: 'Hex color' })).toBeNull()

    h.up(EMPTY)

    expect(h.store.get(paintPreviewDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ fill: '#ff5500' })
    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store)).toMatchObject({ selection: ['a'] })
    expect(peekUndo(h.store).icon.shapes[0]).toMatchObject({ fill: '#ff5500' })
  })

  async function openPickerWithTypedHex(h: Harness) {
    await userEvent.click(screen.getByLabelText('Fill color'))
    const hex = screen.getByLabelText('Hex color')
    await userEvent.clear(hex)
    await userEvent.type(hex, 'ff5500{Enter}')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(h.store.get(paintPreviewDraftAtom)).not.toBeNull()
  }

  // Flipped with the click-and-move slice: nothing stops a press on a shape any
  // more, so the picker's listener sees it and dismisses first.
  it('S-08: the color picker dismiss commits as its own entry before a click on a shape selects it', async () => {
    const h = setupWithPanel(['a'])
    await openPickerWithTypedHex(h)
    const target = shapeElement(h, 1)

    h.fire(target, 'pointerdown', [24, 24])

    expect(screen.queryByRole('textbox', { name: 'Hex color' })).toBeNull()

    h.fire(target, 'pointerup', [24, 24], { buttons: 0 })

    expect(h.store.get(paintPreviewDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ fill: '#ff5500' })
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(2)
    expect(peekUndo(h.store)).toMatchObject({ selection: ['a'] })
    expect(peekUndo(h.store).icon.shapes[0]).toMatchObject({ fill: '#ff5500' })
  })

  // Flipped with the resize slice: nothing stops a press on a handle any more,
  // so the picker's listener sees it and dismisses first.
  it('S-08: the color picker dismiss commits as its own entry before a press on a handle', async () => {
    const h = setupWithPanel(['a'])
    await openPickerWithTypedHex(h)
    const se = handleHit(h, 'se')

    h.fire(se, 'pointerdown', [8, 8])

    expect(screen.queryByRole('textbox', { name: 'Hex color' })).toBeNull()

    h.fire(se, 'pointerup', [8, 8], { buttons: 0 })

    expect(h.store.get(paintPreviewDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ fill: '#ff5500' })
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).icon.shapes[0]).toMatchObject({ fill: '#000000' })
  })
})
