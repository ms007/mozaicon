import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/primitives/Tooltip'
import { isActiveToolBusy, switchTool } from '@/features/canvas/input/activeTool'
import { quantize } from '@/lib/util/number'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { firePointer, pressKey, renderArtboard } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { drawDraftAtom } from '@/test/gestureViews'
import { countUndoSteps, resetHistory } from '@/test/history'

import { CanvasSettingsBar } from './CanvasSettingsBar'

const shapes = [makeRect({ id: 'r1', x: 2.3, y: 2.3, width: 4, height: 4 })]

function setup(tool: 'select' | 'rect' = 'rect', { keepDefault = false } = {}) {
  const h = renderArtboard(
    (store) => {
      store.set(activeIconAtom, makeIcon(shapes))
      if (!keepDefault) store.set(snapToPixelGridAtom, false)
      switchTool(store, tool)
      resetHistory(store)
    },
    <TooltipProvider>
      <CanvasSettingsBar />
    </TooltipProvider>,
  )
  const toggle = () => screen.getByRole('button', { name: 'Snap to pixel grid' })
  return { ...h, toggle }
}

function pressShiftG(init: KeyboardEventInit = {}) {
  pressKey('G', { code: 'KeyG', shiftKey: true, ...init })
}

describe('CanvasSettingsBar', () => {
  it('shows the snap toggle pressed on load, because snapping is on by default', () => {
    const h = setup('rect', { keepDefault: true })

    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows the snap toggle unpressed while snapping is off', () => {
    const h = setup()

    expect(h.toggle()).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows the toggle pressed while snapping is on', () => {
    const h = setup()
    act(() => {
      h.store.set(snapToPixelGridAtom, true)
    })

    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')
  })

  it('clicking the toggle switches the setting back and forth', async () => {
    const h = setup()

    await userEvent.click(h.toggle())
    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(h.toggle())
    expect(h.store.get(snapToPixelGridAtom)).toBe(false)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'false')
  })

  it('a press on the toggle starts no canvas gesture', () => {
    const h = setup('rect')

    act(() => {
      firePointer(h.toggle(), 'pointerdown', { clientX: 20, clientY: 20 })
    })

    expect(isActiveToolBusy(h.store.get)).toBe(false)
    expect(h.capture.setCapture).not.toHaveBeenCalled()
  })

  it('toggling changes no shape and creates no history entry', async () => {
    const h = setup()

    await userEvent.click(h.toggle())
    pressShiftG()

    expect(h.store.get(activeIconAtom).shapes).toEqual(shapes)
    expect(countUndoSteps(h.store)).toBe(0)
  })

  it('shows the label and Shift+G in the tooltip', async () => {
    const h = setup()

    await userEvent.hover(h.toggle())

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Snap to pixel grid')
    expect(tooltip).toHaveTextContent('Shift+G')
  })

  it.each([
    [true, 'Hold G while dragging to turn it off'],
    [false, 'Hold G while dragging to turn it on'],
  ])('with snapping %s, the tooltip hints "%s"', async (snap, hint) => {
    const h = setup()
    act(() => {
      h.store.set(snapToPixelGridAtom, snap)
    })

    await userEvent.hover(h.toggle())

    expect(await screen.findByRole('tooltip')).toHaveTextContent(hint)
  })
})

describe('holding G on the canvas', () => {
  function keyboard(type: 'keydown' | 'keyup', key: string, init: KeyboardEventInit = {}) {
    act(() => {
      window.dispatchEvent(new KeyboardEvent(type, { key, code: 'KeyG', bubbles: true, ...init }))
    })
  }

  // Client px map to viewBox units at CTM_SCALE 2.
  function startDraw(h: ReturnType<typeof setup>, init: Record<string, unknown> = {}) {
    h.down([6.8, 11.4], init)
    h.move([20.2, 19.8], init)
    h.frames.flush()
  }

  function draftBox(h: ReturnType<typeof setup>) {
    const shape = h.store.get(drawDraftAtom)
    return shape && [shape.x, shape.y, shape.width, shape.height].map((v) => quantize(v))
  }

  it('inverts snapping while held and leaves the setting alone', () => {
    const h = setup()
    act(() => {
      h.store.set(snapToPixelGridAtom, true)
    })
    startDraw(h)
    expect(draftBox(h)).toEqual([3, 6, 7, 4])

    keyboard('keydown', 'g')
    expect(draftBox(h)).toEqual([3, 6, 7.1, 3.9])

    keyboard('keyup', 'g')
    expect(draftBox(h)).toEqual([3, 6, 7, 4])
    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('inverts snapping from the first frame when G is already down at the press', () => {
    const h = setup()
    act(() => {
      h.store.set(snapToPixelGridAtom, true)
    })
    keyboard('keydown', 'g')
    startDraw(h)
    expect(draftBox(h)).toEqual([3, 6, 7.1, 3.9])

    keyboard('keyup', 'g')
    expect(draftBox(h)).toEqual([3, 6, 7, 4])
  })

  it('forgets a held G on a window blur', () => {
    const h = setup()
    act(() => {
      h.store.set(snapToPixelGridAtom, true)
    })
    keyboard('keydown', 'g')
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    startDraw(h)
    expect(draftBox(h)).toEqual([3, 6, 7, 4])
  })

  it('matches the physical key when Option turns G into another character', () => {
    const h = setup()
    startDraw(h, { altKey: true })

    expect(draftBox(h)?.slice(0, 2)).toEqual([-3.3, 1.5])

    keyboard('keydown', '©', { altKey: true })
    expect(draftBox(h)?.slice(0, 2)).toEqual([-3.2, 1.4])
  })

  it.each(['rect', 'select'] as const)(
    'Shift+G during a %s gesture leaves the setting unchanged',
    (tool) => {
      const h = setup(tool)
      const shape = h.shapeElements().at(0)
      if (!shape) throw new Error('no shape rendered')
      h.fire(shape, 'pointerdown', [6, 6])
      h.move([16, 16])
      h.frames.flush()
      expect(isActiveToolBusy(h.store.get)).toBe(true)

      pressShiftG()

      expect(h.store.get(snapToPixelGridAtom)).toBe(false)
    },
  )

  it('Shift+G during a marquee still toggles the setting', () => {
    const h = setup('select')
    h.down([40, 40])
    h.move([50, 50])
    h.frames.flush()

    pressShiftG()

    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
  })
})

describe('Shift+G', () => {
  it('toggles the setting on the canvas', () => {
    const h = setup()

    pressShiftG()
    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')

    pressShiftG()
    expect(h.store.get(snapToPixelGridAtom)).toBe(false)
  })

  it('toggles the setting with the Select tool too', () => {
    const h = setup('select')

    pressShiftG()

    expect(h.store.get(snapToPixelGridAtom)).toBe(true)
  })

  it('a plain G without Shift does not toggle', () => {
    const h = setup()

    pressKey('g', { code: 'KeyG' })

    expect(h.store.get(snapToPixelGridAtom)).toBe(false)
  })

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    'with %o held does not toggle',
    (mods) => {
      const h = setup()

      pressShiftG(mods)

      expect(h.store.get(snapToPixelGridAtom)).toBe(false)
    },
  )

  it('typing a capital G in a text field enters the letter and leaves the setting alone', async () => {
    const h = setup()
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      input.focus()
      await userEvent.keyboard('{Shift>}G{/Shift}')

      expect(input.value).toBe('G')
      expect(h.store.get(snapToPixelGridAtom)).toBe(false)
    } finally {
      input.remove()
    }
  })
})
