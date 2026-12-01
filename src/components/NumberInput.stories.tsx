import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { type EndStepRun, NumberInput } from './NumberInput'

const meta = {
  title: 'Components/NumberInput',
  component: NumberInput,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof NumberInput>

export default meta
type Story = StoryObj<typeof meta>

function Stateful(props: Omit<React.ComponentProps<typeof NumberInput>, 'onCommit'>) {
  const [value, setValue] = useState(props.value)
  return <NumberInput {...props} value={value} onCommit={setValue} />
}

const noop = () => undefined

export const Default: Story = {
  args: { value: 24, label: 'Size', step: 1, onCommit: noop },
  render: (args) => <Stateful {...args} />,
}

export const AxisLabel: Story = {
  args: { value: 100, label: 'X position', step: 1, prefix: 'X', onCommit: noop },
  render: (args) => <Stateful {...args} />,
}

export const UnitSuffix: Story = {
  args: { value: 16, label: 'Font size', step: 1, suffix: 'px', onCommit: noop },
  render: (args) => <Stateful {...args} />,
}

export const LeadingIcon: Story = {
  args: {
    value: 360,
    label: 'Rotation',
    step: 1,
    min: 0,
    max: 360,
    prefix: '↻',
    suffix: '°',
    onCommit: noop,
  },
  render: (args) => <Stateful {...args} />,
}

export const WithPrecision: Story = {
  args: {
    value: 1.5,
    label: 'Opacity',
    step: 0.1,
    fineStep: 0.01,
    precision: 2,
    min: 0,
    max: 1,
    onCommit: noop,
  },
  render: (args) => <Stateful {...args} />,
}

export const Disabled: Story = {
  args: { value: 42, label: 'Locked', disabled: true, suffix: 'px', onCommit: noop },
  render: (args) => <Stateful {...args} />,
}

export const AbsentValue: Story = {
  args: { value: undefined, placeholder: 'Mixed', label: 'Width', prefix: 'W', onCommit: noop },
  render: (args) => <Stateful {...args} />,
}

function StepRunDemo() {
  const [value, setValue] = useState(48)
  const [runs, setRuns] = useState<string[]>([])

  function beginRun(): EndStepRun {
    const start = value
    return (outcome) => {
      if (outcome === 'revert') setValue(start)
      setRuns((r) => [...r, `${outcome} (run began at ${String(start)})`])
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <NumberInput
        value={value}
        onCommit={setValue}
        onStepRun={beginRun}
        label="Width"
        prefix="W"
        min={0}
      />
      <p className="text-muted-foreground text-xs">stored {value}</p>
      <ul className="text-muted-foreground text-xs">
        {runs.map((run, i) => (
          <li key={i}>{run}</li>
        ))}
      </ul>
    </div>
  )
}

export const ArrowStepRun: Story = {
  args: { value: 0, label: 'Width', onCommit: noop },
  render: () => <StepRunDemo />,
}

function AxisGroup() {
  const [x, setX] = useState(100)
  const [y, setY] = useState(200)
  const [w, setW] = useState(48)
  const [h, setH] = useState(48)
  return (
    <div className="grid grid-cols-2 gap-2">
      <NumberInput value={x} onCommit={setX} label="X position" prefix="X" step={1} />
      <NumberInput value={y} onCommit={setY} label="Y position" prefix="Y" step={1} />
      <NumberInput value={w} onCommit={setW} label="Width" prefix="W" step={1} min={1} />
      <NumberInput value={h} onCommit={setH} label="Height" prefix="H" step={1} min={1} />
    </div>
  )
}

export const PositionAndSize: Story = {
  args: { value: 0, label: 'X', step: 1, onCommit: noop },
  render: () => <AxisGroup />,
}
