import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { paintPreviewDraftAtom } from '@/store/atoms/gestures/paintPreview'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { countUndoSteps } from '@/test/history'
import { renderWithStore } from '@/test/renderWithStore'

import { FillColorControl } from './FillColorControl'

async function openPicker() {
  const { store } = renderWithStore(<FillColorControl />, (s) => {
    s.set(activeIconAtom, {
      id: 'icon',
      name: 'Test',
      viewBox: [0, 0, 24, 24],
      shapes: [
        {
          id: 'r1',
          type: 'rect',
          name: 'Rect',
          visible: true,
          locked: false,
          x: 0,
          y: 0,
          width: 10,
          height: 8,
          corners: { radii: [0, 0, 0, 0], style: 'rounded', smoothing: 0 },
          fill: '#000000',
        },
      ],
    })
    s.set(selectShapesCommand, ['r1'])
  })
  const user = userEvent.setup()
  const steps = countUndoSteps(store)
  await user.click(swatch())
  return {
    user,
    fill: () => store.get(activeIconAtom).shapes[0].fill,
    preview: () => store.get(paintPreviewDraftAtom)?.r1.fill,
    newSteps: () => countUndoSteps(store) - steps,
  }
}

const swatch = () => screen.getByRole('button', { name: 'Fill color' })
const triggerField = () => screen.getByRole('textbox', { name: 'Fill color hex' })
const hexField = () => screen.getByRole('textbox', { name: 'Hex color' })
const picker = () => screen.queryByRole('dialog', { name: 'Fill color' })

describe('ColorControl', () => {
  it('tells assistive technology that the swatch opens the picker', async () => {
    const { user } = await openPicker()
    expect(swatch()).toHaveAttribute('aria-haspopup', 'dialog')
    expect(swatch()).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(swatch()).toHaveAttribute('aria-expanded', 'false')
  })

  it('moves the focus into the picker and back to the swatch', async () => {
    const { user } = await openPicker()
    expect(picker()).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    expect(picker()).not.toBeInTheDocument()
    expect(swatch()).toHaveFocus()
  })

  it('Escape discards the text in the hex field first, then closes and reverts', async () => {
    const { user, fill, preview, newSteps } = await openPicker()
    await user.clear(hexField())
    await user.type(hexField(), 'ff5500{Enter}')
    await user.clear(hexField())
    await user.type(hexField(), '12')

    await user.keyboard('{Escape}')
    expect(hexField()).toHaveValue('ff5500')
    expect(preview()).toBe('#ff5500')

    await user.keyboard('{Escape}')
    expect(picker()).not.toBeInTheDocument()
    expect(preview()).toBeUndefined()
    expect(fill()).toBe('#000000')
    expect(newSteps()).toBe(0)
  })

  it('typing in the trigger field goes through the preview while the picker is open', async () => {
    const { user, fill, preview, newSteps } = await openPicker()
    await user.clear(triggerField())
    await user.type(triggerField(), 'ff5500{Enter}')

    expect(picker()).toBeInTheDocument()
    expect(preview()).toBe('#ff5500')
    expect(hexField()).toHaveValue('ff5500')
    expect(fill()).toBe('#000000')
    expect(newSteps()).toBe(0)
  })

  it('Escape in the trigger field closes the open picker and reverts', async () => {
    const { user, fill, preview } = await openPicker()
    await user.clear(triggerField())
    await user.type(triggerField(), 'ff5500{Enter}{Escape}')
    expect(picker()).not.toBeInTheDocument()
    expect(preview()).toBeUndefined()
    expect(fill()).toBe('#000000')
  })

  it.each([
    ['trigger field', triggerField],
    ['hex field', hexField],
  ])('a press outside commits text still in the %s as one step', async (_, field) => {
    const { user, fill, preview, newSteps } = await openPicker()
    await user.clear(field())
    await user.type(field(), 'ff5500')

    await user.click(document.body)

    expect(picker()).not.toBeInTheDocument()
    expect(preview()).toBeUndefined()
    expect(fill()).toBe('#ff5500')
    expect(newSteps()).toBe(1)
  })

  it('a click on the swatch closes the open picker and commits', async () => {
    const { user, fill, newSteps } = await openPicker()
    await user.clear(hexField())
    await user.type(hexField(), 'ff5500{Enter}')
    await user.click(swatch())
    expect(picker()).not.toBeInTheDocument()
    expect(fill()).toBe('#ff5500')
    expect(newSteps()).toBe(1)
  })
})
