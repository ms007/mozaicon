import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/primitives/Tooltip'
import { isActiveToolBusy, switchTool } from '@/features/canvas/input/activeTool'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { firePointer, pressKey, renderArtboard } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, resetHistory } from '@/test/history'

import { CanvasSettingsBar } from './CanvasSettingsBar'

const shapes = [makeRect({ id: 'r1', x: 2.3, y: 2.3, width: 4, height: 4 })]

function setup(tool: 'select' | 'rect' = 'rect') {
  const h = renderArtboard(
    (store) => {
      store.set(activeIconAtom, makeIcon(shapes))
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
