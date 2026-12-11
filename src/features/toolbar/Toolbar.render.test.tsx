import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TooltipProvider } from '@/components/primitives/Tooltip'
import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { renderWithStore } from '@/test/renderWithStore'

import { Toolbar } from './Toolbar'

function renderToolbar() {
  return renderWithStore(
    <TooltipProvider>
      <Toolbar />
    </TooltipProvider>,
  )
}

describe('Toolbar', () => {
  it('shows a Select button before Rectangle, pressed by default', () => {
    renderToolbar()

    const buttons = screen.getAllByRole('radio')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Select', 'Rectangle'])
    expect(screen.getByRole('radio', { name: 'Select' })).toHaveAttribute('data-state', 'on')
  })

  it('the Select button switches back from Rect', async () => {
    const { store } = renderToolbar()
    act(() => {
      switchTool(store, 'rect')
    })
    expect(screen.getByRole('radio', { name: 'Rectangle' })).toHaveAttribute('data-state', 'on')

    await userEvent.click(screen.getByRole('radio', { name: 'Select' }))

    expect(store.get(activeToolAtom)).toBe('select')
  })
})
