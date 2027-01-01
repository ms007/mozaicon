import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Button } from './Button'
import { Tooltip, TooltipContent, TooltipTrigger } from './Tooltip'

// beui's default, in ms.
const OPEN_DELAY = 120

function setup() {
  render(
    <>
      {['Undo', 'Redo'].map((name) => (
        <Tooltip key={name}>
          <TooltipTrigger asChild>
            <Button aria-label={name} />
          </TooltipTrigger>
          <TooltipContent>{name} the last step</TooltipContent>
        </Tooltip>
      ))}
    </>,
  )
  return { user: userEvent.setup() }
}

// The tooltip stays open while the pointer may be on its way to it, and without layout
// every box sits at 0,0. So the pointer leaves with one move and goes away with the next.
const AWAY = [500, 900].map((at) => ({
  target: document.body,
  coords: { clientX: at, clientY: at },
}))

const button = (name: string) => screen.getByRole('button', { name })
const tooltip = (name: string) => screen.findByRole('tooltip', { name: `${name} the last step` })
const expectClosed = () =>
  waitFor(() => {
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

async function expectStaysClosed() {
  await new Promise((resolve) => setTimeout(resolve, OPEN_DELAY * 2))
  expect(screen.queryByRole('tooltip', { hidden: true })).not.toBeInTheDocument()
}

describe('Tooltip', () => {
  it('opens on hover, describes its trigger and closes when the pointer leaves', async () => {
    const { user } = setup()

    await user.hover(button('Undo'))
    expect(await tooltip('Undo')).toBeInTheDocument()
    expect(button('Undo')).toHaveAccessibleDescription('Undo the last step')

    await user.pointer(AWAY)
    await expectClosed()
    expect(button('Undo')).not.toHaveAccessibleDescription()
  })

  it('opens on keyboard focus and closes on blur', async () => {
    const { user } = setup()

    await user.tab()
    expect(button('Undo')).toHaveFocus()
    expect(await tooltip('Undo')).toBeInTheDocument()

    await user.tab({ shift: true })
    expect(button('Undo')).not.toHaveFocus()
    await expectClosed()
  })

  it('closes on Escape and leaves the focus on its trigger', async () => {
    const { user } = setup()
    await user.tab()
    await tooltip('Undo')

    await user.keyboard('{Escape}')

    await expectClosed()
    expect(button('Undo')).toHaveFocus()
  })

  it('closes on a press and stays closed while the pointer rests on the trigger', async () => {
    const { user } = setup()
    await user.hover(button('Undo'))
    await tooltip('Undo')

    await user.click(button('Undo'))

    await expectClosed()
    await expectStaysClosed()
  })

  it.each(['Enter', 'Space'])('closes on a press with %s and does not reopen', async (key) => {
    const { user } = setup()
    await user.tab()
    await tooltip('Undo')

    await user.keyboard(`[${key}]`)
    await expectClosed()

    await user.keyboard(`[${key}]`)
    await expectStaysClosed()
  })

  it('closes on Escape when the focused field keeps the key to itself', async () => {
    const { user } = setup()
    render(
      <input
        aria-label="Name"
        onKeyDown={(event) => {
          event.stopPropagation()
        }}
      />,
    )
    await user.click(screen.getByRole('textbox', { name: 'Name' }))
    await user.hover(button('Undo'))
    await tooltip('Undo')

    await user.keyboard('{Escape}')

    await expectClosed()
  })

  it('closes on a press outside', async () => {
    const { user } = setup()
    await user.tab()
    await tooltip('Undo')

    await user.click(document.body)

    await expectClosed()
  })

  it('shows one tooltip at a time', async () => {
    const { user } = setup()
    await user.tab()
    await tooltip('Undo')

    await user.hover(button('Redo'))

    expect(await tooltip('Redo')).toBeInTheDocument()
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
  })
})
