import type { Meta, StoryObj } from '@storybook/react-vite'

import { EditableLabel } from './EditableLabel'
import { NumberInput } from './NumberInput'
import { Input } from './primitives/Input'
import { SwatchInput } from './SwatchInput'

const meta = {
  title: 'Components/Fields',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

// Hover, focus and the rename field (double-click the name) need the pointer.
export const BothThemes: Story = {
  // The light tokens sit on :root, so the left column is only light while the page is.
  globals: { theme: 'light' },
  render: () => (
    <div className="grid grid-cols-2">
      {['light', 'dark'].map((theme) => (
        <div key={theme} className={`${theme} bg-card text-card-foreground p-6`}>
          <div className="flex w-56 flex-col gap-3">
            <Input aria-label={`Text, ${theme}`} defaultValue="Text" />
            <Input aria-label={`Empty, ${theme}`} placeholder="Placeholder" />
            <Input aria-label={`Disabled, ${theme}`} defaultValue="Disabled" disabled />
            <Input aria-label={`Invalid, ${theme}`} defaultValue="Invalid" aria-invalid />
            <div className="grid grid-cols-2 gap-2">
              <NumberInput label={`X, ${theme}`} prefix="X" value={-12.75} onCommit={noop} />
              <NumberInput label={`Y, ${theme}`} prefix="Y" placeholder="Mixed" onCommit={noop} />
              <NumberInput label={`W, ${theme}`} prefix="W" value={9} disabled onCommit={noop} />
              <NumberInput label={`S, ${theme}`} suffix="px" value={2} onCommit={noop} />
            </div>
            <SwatchInput
              color="#6366f1"
              swatchLabel={`Edit color, ${theme}`}
              hexLabel={`Hex color, ${theme}`}
              onChange={noop}
            />
            <div className="bg-accent flex rounded-full">
              <EditableLabel name="Double-click to rename" onRename={noop} />
            </div>
          </div>
        </div>
      ))}
    </div>
  ),
}
