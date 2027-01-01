import type { Meta, StoryObj } from '@storybook/react-vite'

import { Layers, Position } from '@/icons'

import { Island } from './Island'
import { PanelSection } from './PanelSection'

const meta = {
  title: 'Components/Island',
  component: Island,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className="bg-muted dark:bg-background relative h-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Island>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    id: 'left',
    label: 'Example',
    title: 'Example',
    children: (
      <>
        <PanelSection id="icons" title="First" icon={<Position />} summary="2, 3">
          <p className="text-sm">Fold this section with its title.</p>
        </PanelSection>
        <PanelSection id="layers" title="Second" icon={<Layers />} summary="4" divided>
          <p className="text-sm">Shrink the island with the button at the top.</p>
        </PanelSection>
      </>
    ),
  },
}
