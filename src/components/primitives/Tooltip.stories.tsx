import type { Meta, StoryObj } from '@storybook/react-vite'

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
