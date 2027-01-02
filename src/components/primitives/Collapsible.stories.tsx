import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import { expect, userEvent, waitFor } from 'storybook/test'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleIndicator,
  CollapsibleTrigger,
} from './Collapsible'

function Example({ title, initialOpen }: { title: string; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen)
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <div className="w-64">
      <Collapsible open={open} onOpenChange={setOpen} triggerRef={ref}>
        <CollapsibleTrigger className="text-md flex h-8 w-full items-center justify-between px-3">
          {title}
          <CollapsibleIndicator />
        </CollapsibleTrigger>
        <CollapsibleContent className="px-3 pt-1 pb-3">
          <p className="text-muted-foreground text-base">
            The height of this text animates when you click the trigger.
          </p>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

const meta = {
  title: 'Primitives/Collapsible',
  component: Example,
  // Not centered, because the trigger would move while the height changes.
  parameters: { layout: 'padded' },
  args: { title: 'Details', initialOpen: true },
} satisfies Meta<typeof Example>

export default meta
type Story = StoryObj<typeof meta>

export const Open: Story = {}

export const Folded: Story = {
  args: { initialOpen: false },
}

export const ContentBelow: Story = {
  render: (args) => (
    <>
      <Example {...args} />
      <p className="border-border w-64 border-t px-3 pt-3 text-base">
        This text follows the height of the content above.
      </p>
    </>
  ),
}

// It ends open and settled, because axe checks the page as the play function leaves it.
export const FoldAndUnfold: Story = {
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('button', { name: 'Details' })
    const region = canvas.getByRole('region', { name: 'Details' })
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByRole('region', { name: 'Details' })).not.toBeInTheDocument()
    await waitFor(() => expect(region.style.height).toBe('0px'))

    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByRole('region', { name: 'Details' })).toBe(region)
    await waitFor(async () => {
      await expect(region.style.height).toBe('auto')
      await expect(region.firstElementChild).toHaveStyle({ opacity: '1' })
    })
  },
}

export const BothThemes: Story = {
  // The light tokens sit on :root, so the left column is only light while the page is.
  globals: { theme: 'light' },
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div className="grid grid-cols-2">
      {['light', 'dark'].map((theme) => (
        <div
          key={theme}
          className={`${theme} bg-card text-card-foreground flex flex-col gap-3 p-6`}
        >
          <Example title={`Open, ${theme}`} initialOpen />
          <Example title={`Folded, ${theme}`} initialOpen={false} />
        </div>
      ))}
    </div>
  ),
}
