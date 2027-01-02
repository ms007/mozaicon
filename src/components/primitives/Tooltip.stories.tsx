import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, screen, userEvent, waitFor } from 'storybook/test'

import { Button } from './Button'
import { Tooltip, TooltipContent, TooltipTrigger } from './Tooltip'

const SIDES = ['top', 'right', 'bottom', 'left'] as const

type ExampleProps = {
  side: (typeof SIDES)[number]
  text: string
}

function Example({ side, text }: ExampleProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button>{side}</Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{text}</TooltipContent>
    </Tooltip>
  )
}

const meta = {
  title: 'Primitives/Tooltip',
  component: Example,
  parameters: { layout: 'centered' },
  args: { side: 'top', text: 'Rectangle (R)' },
} satisfies Meta<typeof Example>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const LongText: Story = {
  args: {
    text: 'Snap to pixel grid (Shift+G). Hold G while dragging to turn it off for as long as the key is down',
  },
}

export const Sides: Story = {
  render: ({ text }) => (
    <div className="flex gap-0.5">
      {SIDES.map((side) => (
        <Example key={side} side={side} text={text} />
      ))}
    </div>
  ),
}

// A tooltip renders into the body, so it takes the theme of the page and not of a column.
export const Light: Story = { ...Sides, globals: { theme: 'light' } }

export const Dark: Story = { ...Sides, globals: { theme: 'dark' } }

// It ends open and settled, because axe checks the page as the play function leaves it.
const Open: Story = {
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('button', { name: 'top' })
    await userEvent.hover(trigger)

    const tooltip = await screen.findByRole('tooltip', { name: 'Rectangle (R)' })
    await waitFor(() => expect(tooltip).toHaveStyle({ opacity: '1', transform: 'none' }))
    await expect(tooltip).toBeVisible()
    await expect(trigger).toHaveAccessibleDescription('Rectangle (R)')
  },
}

export const OpenLight: Story = { ...Open, globals: { theme: 'light' } }

export const OpenDark: Story = { ...Open, globals: { theme: 'dark' } }
