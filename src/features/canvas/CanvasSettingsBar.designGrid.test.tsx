import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/primitives/Tooltip'
import { isActiveToolBusy, switchTool } from '@/features/canvas/input/activeTool'
import { showDesignGridAtom } from '@/store/atoms/designGrid'
import { activeIconAtom } from '@/store/atoms/project'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { addIconCommand } from '@/store/commands/iconCommands'
import { pressKey, renderArtboard } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, resetHistory } from '@/test/history'

import { CanvasSettingsBar } from './CanvasSettingsBar'

const shapes = [makeRect({ id: 'r1', x: 2, y: 2, width: 4, height: 4 })]

function setup(tool: 'select' | 'rect' = 'rect') {
  const h = renderArtboard(
    (store) => {
      store.set(activeIconAtom, makeIcon(shapes))
      store.set(snapToPixelGridAtom, false)
      switchTool(store, tool)
      resetHistory(store)
    },
    <TooltipProvider>
      <CanvasSettingsBar />
    </TooltipProvider>,
  )
  const toggle = () => screen.getByRole('button', { name: 'Show design grid' })
  const designGrid = () => h.container.querySelector('[data-testid="design-grid"]')
  return { ...h, toggle, designGrid }
}

function pressShiftK(init: KeyboardEventInit = {}) {
  pressKey('K', { code: 'KeyK', shiftKey: true, ...init })
}

describe('Design Grid toggle', () => {
  it('is unpressed on load and the Design Grid is hidden', () => {
    const h = setup()

    expect(h.toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(h.designGrid()).toBeNull()
  })

  it('sits next to the snap toggle', () => {
    setup()

    const buttons = screen
      .getByRole('toolbar', { name: 'Canvas settings' })
      .querySelectorAll('button')
    expect([...buttons].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Snap to pixel grid',
      'Show design grid',
    ])
  })

  it('clicking it shows and hides the Design Grid', async () => {
    const h = setup()

    await userEvent.click(h.toggle())
    expect(h.store.get(showDesignGridAtom)).toBe(true)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(h.designGrid()).not.toBeNull()

    await userEvent.click(h.toggle())
    expect(h.store.get(showDesignGridAtom)).toBe(false)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(h.designGrid()).toBeNull()
  })

  it('shows the label and Shift+K in the tooltip', async () => {
    const h = setup()

    await userEvent.hover(h.toggle())

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Show design grid')
    expect(tooltip).toHaveTextContent('Shift+K')
  })

  it('toggling changes no shape and creates no history entry', async () => {
    const h = setup()

    await userEvent.click(h.toggle())
    pressShiftK()

    expect(h.store.get(activeIconAtom).shapes).toEqual(shapes)
    expect(countUndoSteps(h.store)).toBe(0)
  })
})

describe('Shift+K', () => {
  it('toggles the Design Grid on the canvas', () => {
    const h = setup()

    pressShiftK()
    expect(h.store.get(showDesignGridAtom)).toBe(true)
    expect(h.toggle()).toHaveAttribute('aria-pressed', 'true')

    pressShiftK()
    expect(h.store.get(showDesignGridAtom)).toBe(false)
  })

  it('matches the physical key when the layout gives another character', () => {
    const h = setup()

    pressKey('˚', { code: 'KeyK', shiftKey: true })

    expect(h.store.get(showDesignGridAtom)).toBe(true)
  })

  it('a plain K without Shift does not toggle', () => {
    const h = setup()

    pressKey('k', { code: 'KeyK' })

    expect(h.store.get(showDesignGridAtom)).toBe(false)
  })

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    'with %o held does not toggle',
    (mods) => {
      const h = setup()

      pressShiftK(mods)

      expect(h.store.get(showDesignGridAtom)).toBe(false)
    },
  )

  it.each(['rect', 'select'] as const)('toggles during a %s gesture', (tool) => {
    const h = setup(tool)
    const shape = h.shapeElements().at(0)
    if (!shape) throw new Error('no shape rendered')
    h.fire(shape, 'pointerdown', [6, 6])
    h.move([16, 16])
    h.frames.flush()
    expect(isActiveToolBusy(h.store.get)).toBe(true)

    pressShiftK()

    expect(h.store.get(showDesignGridAtom)).toBe(true)
    expect(isActiveToolBusy(h.store.get)).toBe(true)
  })

  it('toggles during a marquee', () => {
    const h = setup('select')
    h.down([40, 40])
    h.move([50, 50])
    h.frames.flush()

    pressShiftK()

    expect(h.store.get(showDesignGridAtom)).toBe(true)
  })

  it('typing a capital K in a text field enters the letter and leaves the setting alone', async () => {
    const h = setup()
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      input.focus()
      await userEvent.keyboard('{Shift>}K{/Shift}')

      expect(input.value).toBe('K')
      expect(h.store.get(showDesignGridAtom)).toBe(false)
    } finally {
      input.remove()
    }
  })

  it('keeps the Design Grid shown when another icon becomes active', () => {
    const h = setup()
    pressShiftK()

    act(() => {
      h.store.set(addIconCommand)
    })

    expect(h.store.get(showDesignGridAtom)).toBe(true)
    expect(h.designGrid()).not.toBeNull()
  })
})
