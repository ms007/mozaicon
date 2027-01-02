import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useState } from 'react'

import { Ellipse, Rect } from '@/icons'

import { ToggleGroup, ToggleGroupItem } from './ToggleGroup'

type Option = { value: string; label: string; icon?: ReactNode }

const TEXT: Option[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
]

const ICONS: Option[] = [
  { value: 'rect', label: 'Rectangle', icon: <Rect /> },
  { value: 'ellipse', label: 'Ellipse', icon: <Ellipse /> },
]

function Example({ options, initial }: { options: Option[]; initial: string | null }) {
  const [value, setValue] = useState(initial)
  return (
    <ToggleGroup
      aria-label="Example"
      values={options.map((option) => option.value)}
      value={value}
      onValueChange={setValue}
      className="bg-secondary text-muted-foreground h-8 w-fit p-0.5"
      markerClassName="bg-background shadow-xs"
    >
      {options.map(({ value: option, label, icon }) => (
        <ToggleGroupItem
          key={option}
          value={option}
          aria-label={icon ? label : undefined}
          className="data-[state=on]:text-foreground text-md px-3"
        >
          {icon ?? label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

const meta = {
  title: 'Primitives/ToggleGroup',
  component: Example,
  parameters: { layout: 'centered' },
  args: { options: TEXT, initial: 'center' },
} satisfies Meta<typeof Example>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Icons: Story = {
  args: { options: ICONS, initial: 'rect' },
}

export const NoneActive: Story = {
  args: { initial: null },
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
          <Example options={TEXT} initial="left" />
          <Example options={TEXT} initial="right" />
          <Example options={ICONS} initial="rect" />
          <Example options={TEXT} initial={null} />
        </div>
      ))}
    </div>
  ),
}
