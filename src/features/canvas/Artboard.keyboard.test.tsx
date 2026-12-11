import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { PropertiesPanel } from '@/features/properties/PropertiesPanel'
import type { ShortcutBinding } from '@/features/shortcuts/registry'
import type { ToolId } from '@/features/toolbar/tools/types'
import { drawToolDraftAtom } from '@/store/atoms/gestures/drawTool'
import { marqueeDraftAtom } from '@/store/atoms/gestures/marquee'
import { moveDraftAtom } from '@/store/atoms/gestures/move'
import { nudgeDraftAtom } from '@/store/atoms/gestures/nudge'
import { paintPreviewDraftAtom } from '@/store/atoms/gestures/paintPreview'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { type ArtboardOptions, pressKey, renderArtboard, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2. Keys fire on window, as a
// browser delivers them with the focus on the body. h.down fires on the
// Artboard div, which is empty canvas.

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4, fill: '#000000' })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4, fill: '#000000' })
const shapes: Shape[] = [a, b]

const EMPTY: [number, number] = [46, 46]
const PAST_THRESHOLD: [number, number] = [36, 36]
const ON_B: [number, number] = [24, 24]

function setup(
  selection: string[] = ['a'],
  tool: ToolId = 'select',
  options: ArtboardOptions = {},
  beside?: React.ReactNode,
) {
  return renderArtboard(
    (store) => {
      store.set(activeIconAtom, makeIcon(shapes))
      switchTool(store, tool)
      seedSelection(store, selection)
    },
    beside,
    options,
  )
}

type Harness = ReturnType<typeof setup>

function keyDown(key: string, init: KeyboardEventInit = {}) {
  let event: KeyboardEvent | undefined
  act(() => {
    event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    window.dispatchEvent(event)
  })
  return event
}

function keyUp(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, ...init }))
  })
}

function blurWindow() {
  act(() => {
    window.dispatchEvent(new Event('blur'))
  })
}

function positions(h: Harness) {
  return h.store.get(activeIconAtom).shapes.map((s) => [s.x, s.y])
}

function drawPastThreshold(h: Harness) {
  h.down(EMPTY)
  h.move(PAST_THRESHOLD)
  h.frames.flush()
}

function shapeB(h: Harness) {
  const el = h.shapeElements().at(1)
  if (!el) throw new Error('shape b not rendered')
  return el
}

describe('Artboard keyboard: the Escape ladder', () => {
  it('K-01: Escape while a tool is busy cancels the tool and nothing else', () => {
    const h = setup(['a'], 'rect')
    drawPastThreshold(h)
    expect(h.store.get(drawToolDraftAtom)).not.toBeNull()

    pressKey('Escape')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-01: Escape during a marquee cancels it and keeps the selection', () => {
    const h = setup(['a'])
    drawPastThreshold(h)
    expect(h.store.get(marqueeDraftAtom)).not.toBeNull()

    pressKey('Escape')

    expect(h.store.get(marqueeDraftAtom)).toBeNull()
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Changed (§5.10): one Escape during a nudge cancels the nudge and nothing else.
  it('K-01: Escape while nudging cancels the nudge and nothing else', () => {
    const h = setup(['a'], 'select', { shortcutsAround: true })
    keyDown('ArrowRight')
    expect(h.store.get(nudgeDraftAtom)).not.toBeNull()

    pressKey('Escape')
    keyUp('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(positions(h)).toEqual([
      [0, 0],
      [10, 10],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-01: Escape while nudging with Rect active cancels the nudge and keeps Rect', () => {
    const h = setup(['a'], 'rect', { shortcutsAround: true })
    keyDown('ArrowRight')

    pressKey('Escape')
    keyUp('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-01: the next Escape after a cancelled nudge runs the next rung', () => {
    const h = setup(['a'], 'rect')
    keyDown('ArrowRight')

    pressKey('Escape')
    keyUp('ArrowRight')
    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('K-02: Escape with no tool busy and Rect active switches to Select and keeps the selection', () => {
    const h = setup(['a'], 'rect')

    pressKey('Escape')

    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-03: Escape with Select idle and a selection clears it as one entry', () => {
    const h = setup(['a', 'b'])

    pressKey('Escape')

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(countUndoSteps(h.store)).toBe(1)
    expect(peekUndo(h.store).selection).toEqual(['a', 'b'])
  })

  it('K-03: Escape with Select idle and no selection does nothing', () => {
    const h = setup([])

    pressKey('Escape')

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard keyboard: tool hotkeys', () => {
  it('K-04: R activates the Rect tool and V the Select tool', () => {
    const h = setup([])

    pressKey('r')
    expect(h.store.get(activeToolAtom)).toBe('rect')

    pressKey('v')
    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  it('K-04: R and V with Ctrl or Meta do nothing', () => {
    const h = setup([])

    pressKey('r', { ctrlKey: true })
    pressKey('r', { metaKey: true })
    expect(h.store.get(activeToolAtom)).toBe('select')

    act(() => {
      switchTool(h.store, 'rect')
    })
    pressKey('v', { ctrlKey: true })
    pressKey('v', { metaKey: true })
    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('K-04: a held hotkey switches once, its auto-repeat is filtered', () => {
    const h = setup([])

    keyDown('r')
    act(() => {
      switchTool(h.store, 'select')
    })
    keyDown('r', { repeat: true })
    keyUp('r')

    expect(h.store.get(activeToolAtom)).toBe('select')
  })
})

describe('Artboard keyboard: Delete', () => {
  it('K-05: Delete removes the selection as one entry', () => {
    const h = setup(['a'])

    pressKey('Delete')

    expect(h.store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['b'])
    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-05: Backspace removes the selection as one entry', () => {
    const h = setup(['a', 'b'])

    pressKey('Backspace')

    expect(h.store.get(activeIconAtom).shapes).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-05: without a selection Delete writes no entry', () => {
    const h = setup([])

    pressKey('Delete')

    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-05: Delete runs during a press below the threshold, because a press freezes nothing', () => {
    const h = setup(['b'])
    const target = shapeB(h)

    h.fire(target, 'pointerdown', ON_B)
    pressKey('Delete')

    expect(h.store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a'])

    h.fire(target, 'pointerup', ON_B, { buttons: 0 })

    expect(h.store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-05: Delete is swallowed by the freeze while a draft is live', () => {
    const h = setup(['a'], 'rect')
    drawPastThreshold(h)

    pressKey('Delete')

    expect(h.store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a', 'b'])
  })
})

describe('Artboard keyboard: nudge', () => {
  it('K-06: an arrow key shows a nudge draft of one unit and the tool stays active', () => {
    const h = setup(['a'], 'rect')

    const event = keyDown('ArrowRight')

    expect(event?.defaultPrevented).toBe(true)
    expect(h.store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 0 })
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(positions(h)[0]).toEqual([0, 0])

    keyUp('ArrowRight')

    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(positions(h)[0]).toEqual([1, 0])
  })

  it('K-06: each arrow maps to its axis', () => {
    const h = setup(['a'])

    keyDown('ArrowUp')
    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 0, dy: -1 })
    keyDown('ArrowLeft')
    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: -1, dy: -1 })
    keyDown('ArrowDown')
    keyDown('ArrowRight')
    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 0, dy: 0 })
  })

  it('K-06: locked and hidden shapes stay out of the nudge, an all-locked selection starts none', () => {
    const h = renderArtboard((store) => {
      store.set(
        activeIconAtom,
        makeIcon([
          { ...a, locked: true },
          { ...b, visible: false },
        ]),
      )
      seedSelection(store, ['a', 'b'])
    })

    const event = keyDown('ArrowRight')

    expect(event?.defaultPrevented).toBe(false)
    expect(h.store.get(nudgeDraftAtom)).toBeNull()
  })

  it('K-06: without a selection an arrow key does nothing', () => {
    const h = setup([])

    keyDown('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
  })

  it('K-07: the last arrow key up commits exactly one moveSelection', () => {
    const h = setup(['a', 'b'])

    keyDown('ArrowRight')
    keyDown('ArrowDown')
    keyUp('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toEqual({ ids: ['a', 'b'], dx: 1, dy: 1 })
    expect(positions(h)[0]).toEqual([0, 0])

    keyUp('ArrowDown')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(positions(h)).toEqual([
      [1, 1],
      [11, 11],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-07: a nudge that sums to zero commits nothing', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    keyDown('ArrowLeft')
    keyUp('ArrowRight')
    keyUp('ArrowLeft')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-08: Escape while nudging drops the draft, and the key up commits nothing', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    keyDown('Escape')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    keyUp('Escape')
    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-08: window blur while nudging drops the draft, and the key up commits nothing', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    blurWindow()

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-08: a hidden tab while nudging drops the draft, and the key up commits nothing', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    setVisibility('hidden')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard keyboard: G-08 for nudge', () => {
  it('G-08: auto-repeat accumulates into one draft and one entry', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    keyDown('ArrowRight', { repeat: true })
    keyDown('ArrowRight', { repeat: true })

    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 3, dy: 0 })

    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([3, 0])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('G-08: Shift steps by 10 and Alt by 0.1', () => {
    const h = setup(['a'])

    keyDown('ArrowRight', { shiftKey: true })
    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 10 })
    keyUp('ArrowRight', { shiftKey: true })

    keyDown('ArrowDown', { altKey: true })
    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 0, dy: 0.1 })
    keyUp('ArrowDown', { altKey: true })

    expect(positions(h)[0]).toEqual([10, 0.1])
    expect(countUndoSteps(h.store)).toBe(2)
  })

  it('G-08: Shift wins over Alt, and modifiers mix within one run', () => {
    const h = setup(['a'])

    keyDown('ArrowRight', { shiftKey: true, altKey: true })
    keyDown('ArrowRight', { repeat: true })
    keyDown('ArrowRight', { repeat: true, altKey: true })

    expect(h.store.get(nudgeDraftAtom)?.dx).toBeCloseTo(11.1)

    keyUp('ArrowRight')

    expect(h.store.get(activeIconAtom).shapes[0]?.x).toBeCloseTo(11.1)
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('G-08: a window blur cancels the nudge, and a fresh press starts a new run', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    keyDown('ArrowRight', { repeat: true })
    blurWindow()
    keyUp('ArrowRight')
    pressKey('ArrowDown')

    expect(positions(h)[0]).toEqual([0, 1])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('G-08: a hidden tab cancels the nudge, a visible one does not', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    setVisibility('visible')

    expect(h.store.get(nudgeDraftAtom)).toMatchObject({ dx: 1 })

    setVisibility('hidden')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard keyboard: editable focus and overlays', () => {
  it('K-09: with a field focused, arrow keys, hotkeys, Delete and Escape are ignored', () => {
    const h = setup(['a'], 'rect')
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    for (const key of ['ArrowRight', 'v', 'Delete', 'Backspace', 'Escape']) {
      act(() => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        input.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
      })
    }

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
    input.remove()
  })

  it('K-09: a binding with bypassEditable still runs with a field focused', () => {
    const run = vi.fn()
    const bindings: ShortcutBinding[] = [
      {
        id: 'test.bypass',
        key: 'F2',
        label: 'Bypass',
        hint: 'bypass',
        bypassEditable: true,
        run,
      },
    ]
    setup(['a'], 'select', { bindings })
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()

    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true }))
    })

    expect(run).toHaveBeenCalledOnce()
    input.remove()
  })

  it('K-10: Escape in an open color picker reverts and closes it, the ladder never sees it', async () => {
    const h = setup(['a'], 'select', { shortcutsAround: true }, <PropertiesPanel />)
    await userEvent.click(screen.getByLabelText('Fill color'))
    const hex = screen.getByLabelText('Hex color')
    await userEvent.clear(hex)
    await userEvent.type(hex, 'ff5500{Enter}')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(h.store.get(paintPreviewDraftAtom)).not.toBeNull()

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByLabelText('Hex color')).toBeNull()
    expect(h.store.get(paintPreviewDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes[0]).toMatchObject({ fill: '#000000' })
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Artboard keyboard: one gesture at a time', () => {
  it('K-11: an arrow key while drawing does nothing', () => {
    const h = setup(['a'], 'rect')
    drawPastThreshold(h)

    keyDown('ArrowRight')
    keyUp('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    expect(h.store.get(drawToolDraftAtom)).not.toBeNull()
    expect(positions(h)[0]).toEqual([0, 0])
  })

  it('K-11: an arrow key while moving does nothing', () => {
    const h = setup(['b'])
    const target = shapeB(h)

    h.fire(target, 'pointerdown', ON_B)
    h.fire(target, 'pointermove', [44, 24])
    h.frames.flush()
    keyDown('ArrowDown')
    keyUp('ArrowDown')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    h.fire(target, 'pointerup', [44, 24], { buttons: 0 })

    expect(positions(h)[1]).toEqual([20, 10])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-11: an arrow key during a marquee does nothing', () => {
    const h = setup(['a'])
    drawPastThreshold(h)

    keyDown('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()
    keyUp('ArrowRight')
  })

  // Changed (§5.10): arrow keys during a press below the threshold do nothing.
  it('K-11: an arrow key during a Rect press below the threshold does nothing, and the draw commits', () => {
    const h = setup(['a'], 'rect')

    h.down(EMPTY)
    const event = keyDown('ArrowRight')

    expect(event?.defaultPrevented).toBe(false)
    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    h.up(EMPTY)
    keyUp('ArrowRight')

    expect(h.store.get(activeIconAtom).shapes).toHaveLength(3)
    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-11: an arrow key during a press on a shape below the threshold does nothing, and the click commits', () => {
    const h = setup(['a'])
    const target = shapeB(h)

    h.fire(target, 'pointerdown', ON_B)
    keyDown('ArrowRight')

    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    h.fire(target, 'pointerup', ON_B, { buttons: 0 })
    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(h.store.get(selectedIdsAtom)).toEqual(['b'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  // Changed (§5.10, K-12): a down while nudging does nothing until its up.
  it('K-12: a Rect press while nudging does nothing, and the nudge commits', () => {
    const h = setup(['a'], 'rect')

    keyDown('ArrowRight')
    drawPastThreshold(h)

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.capture.setCapture).not.toHaveBeenCalled()

    h.up(PAST_THRESHOLD)
    keyUp('ArrowRight')

    expect(h.store.get(activeIconAtom).shapes.map((s) => s.id)).toEqual(['a', 'b'])
    expect(positions(h)[0]).toEqual([1, 0])
    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-12: a press on a shape while nudging does nothing, and the nudge commits', () => {
    const h = setup(['a'])
    const target = shapeB(h)

    keyDown('ArrowRight')
    h.fire(target, 'pointerdown', ON_B)
    h.fire(target, 'pointermove', [44, 24])
    h.frames.flush()

    expect(h.store.get(moveDraftAtom)).toBeNull()

    h.fire(target, 'pointerup', [44, 24], { buttons: 0 })
    keyUp('ArrowRight')

    expect(positions(h)).toEqual([
      [1, 0],
      [10, 10],
    ])
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-12: a marquee while nudging does nothing, and the nudge commits', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    h.down(EMPTY)
    h.move([2, 2])
    h.frames.flush()

    expect(h.store.get(marqueeDraftAtom)).toBeNull()

    h.up([2, 2])
    keyUp('ArrowRight')

    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(positions(h)[0]).toEqual([1, 0])
    expect(countUndoSteps(h.store)).toBe(1)
  })

  it('K-12: a press after the nudge has ended starts a gesture again', () => {
    const h = setup(['a'], 'rect')

    keyDown('ArrowRight')
    keyUp('ArrowRight')
    drawPastThreshold(h)

    expect(h.store.get(drawToolDraftAtom)).not.toBeNull()
  })
})

describe('Artboard keyboard: a hotkey while a tool is busy', () => {
  it('K-13: V while drawing cancels the draw, then switches to Select', () => {
    const h = setup(['a'], 'rect')
    drawPastThreshold(h)

    pressKey('v')

    expect(h.store.get(drawToolDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('select')

    h.up(PAST_THRESHOLD)

    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-13: R during a marquee cancels it, then switches to Rect', () => {
    const h = setup(['a'])
    drawPastThreshold(h)

    pressKey('r')

    expect(h.store.get(marqueeDraftAtom)).toBeNull()
    expect(h.store.get(activeToolAtom)).toBe('rect')

    h.up(PAST_THRESHOLD)

    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(h.store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  // Changed (§5.10, K-13): a tool switch during a nudge cancels it first.
  it('K-13: R while nudging cancels the nudge, then switches to Rect', () => {
    const h = setup(['a'])

    keyDown('ArrowRight')
    pressKey('r')

    expect(h.store.get(activeToolAtom)).toBe('rect')
    expect(h.store.get(nudgeDraftAtom)).toBeNull()

    keyUp('ArrowRight')

    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('K-13: V while nudging with Rect cancels the nudge, then switches to Select', () => {
    const h = setup(['a'], 'rect')

    keyDown('ArrowRight')
    pressKey('v')
    keyUp('ArrowRight')

    expect(h.store.get(activeToolAtom)).toBe('select')
    expect(positions(h)[0]).toEqual([0, 0])
    expect(countUndoSteps(h.store)).toBe(0)
  })
})
