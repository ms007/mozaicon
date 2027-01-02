import type { Meta, StoryObj } from '@storybook/react-vite'

import { ThemeSwitch } from './ThemeSwitch'

// The switch stores the choice, but the story's own theme follows the Storybook toolbar.
const meta = {
  title: 'Components/ThemeSwitch',
  component: ThemeSwitch,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof ThemeSwitch>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
