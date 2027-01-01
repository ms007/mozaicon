import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { Slider, type SliderProps } from './Slider'

function StatefulSlider({ value: initial, ...props }: SliderProps) {
  const [value, setValue] = useState(initial)
  return <Slider {...props} value={value} onValueChange={setValue} />
}

const meta = {
  title: 'Primitives/Slider',
  component: Slider,
  parameters: { layout: 'centered' },
  decorators: [(Story) => <div className="w-48">{Story()}</div>],
  render: (args) => <StatefulSlider {...args} />,
  args: { label: 'Smoothing', value: 50, format: (value) => `${String(value)}%` },
} satisfies Meta<typeof Slider>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const AtMin: Story = {
  args: { value: 0 },
}

export const AtMax: Story = {
  args: { value: 100 },
}

export const Disabled: Story = {
  args: { disabled: true },
}

export const Steps: Story = {
  args: { label: 'Opacity', value: 0.5, max: 1, step: 0.05, format: String },
}

const VALUES = [0, 15, 50, 85, 100]

export const BothThemes: Story = {
  // The light tokens sit on :root, so the left column is only light while the page is.
  globals: { theme: 'light' },
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <div className="w-screen">{Story()}</div>],
  render: (args) => (
    <div className="grid grid-cols-2">
      {['light', 'dark'].map((theme) => (
        <div key={theme} className={`${theme} bg-card text-card-foreground p-6`}>
          <div className="flex w-48 flex-col gap-3">
            {VALUES.map((value) => (
              <StatefulSlider key={value} {...args} value={value} />
            ))}
            <StatefulSlider {...args} disabled />
          </div>
        </div>
      ))}
    </div>
  ),
}
