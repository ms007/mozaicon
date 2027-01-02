import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import { expect, screen, userEvent, waitFor, within } from 'storybook/test'

import { Button } from './Button'
import { Popover } from './Popover'

const SIDES = ['top', 'right', 'bottom', 'left'] as const

function Example({ side }: { side: (typeof SIDES)[number] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
  }
  return (
    <>
      <Button
        ref={ref}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
        }}
      >
        {side}
      </Button>
      <Popover
        open={open}
        onDismiss={close}
        anchorRef={ref}
        returnFocusRef={ref}
        placement={side}
        aria-label={`Opens ${side}`}
        className="flex w-48 flex-col gap-3"
      >
        <p className="text-base">Press Escape or click outside to close.</p>
        <Button onClick={close}>Close</Button>
      </Popover>
    </>
  )
}

const meta = {
  title: 'Primitives/Popover',
  component: Example,
  parameters: { layout: 'centered' },
  args: { side: 'bottom' },
} satisfies Meta<typeof Example>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Sides: Story = {
  render: () => (
    <div className="flex gap-0.5">
      {SIDES.map((side) => (
        <Example key={side} side={side} />
      ))}
    </div>
  ),
}

// A popover renders into the body, so it takes the theme of the page and not of a column.
export const Light: Story = { ...Sides, globals: { theme: 'light' } }

export const Dark: Story = { ...Sides, globals: { theme: 'dark' } }

// It ends open and settled, because axe checks the page as the play function leaves it.
const Open: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'bottom' }))

    const panel = await screen.findByRole('dialog', { name: 'Opens bottom' })
    await waitFor(() => expect(panel).toHaveStyle({ opacity: '1', transform: 'none' }))
    await expect(panel).toBeVisible()
    await expect(within(panel).getByRole('button', { name: 'Close' })).toHaveFocus()
  },
}

export const OpenLight: Story = { ...Open, globals: { theme: 'light' } }

export const OpenDark: Story = { ...Open, globals: { theme: 'dark' } }
