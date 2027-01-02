import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Popover, type PopoverDismissReason } from './Popover'

function Example({ onDismiss }: { onDismiss: (reason: PopoverDismissReason) => void }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button>Before</button>
      <div ref={anchorRef}>
        <button
          ref={triggerRef}
          onClick={() => {
            setOpen(true)
          }}
        >
          Open
        </button>
        <input aria-label="Anchor field" />
      </div>
      <Popover
        open={open}
        onDismiss={(reason) => {
          onDismiss(reason)
          setOpen(false)
        }}
        anchorRef={anchorRef}
        returnFocusRef={triggerRef}
        aria-label="Example"
      >
        <input aria-label="Panel field" />
        <button
          onClick={() => {
            setOpen(false)
          }}
        >
          Close
        </button>
      </Popover>
    </>
  )
}

const button = (name: string) => screen.getByRole('button', { name })
const field = (name: string) => screen.getByRole('textbox', { name })
const panel = () => screen.queryByRole('dialog', { name: 'Example' })

async function setup() {
  const onDismiss = vi.fn()
  render(<Example onDismiss={onDismiss} />)
  const user = userEvent.setup()
  await user.click(button('Open'))
  return { user, onDismiss }
}

describe('Popover', () => {
  it('is not in the document until it opens', () => {
    render(<Example onDismiss={vi.fn()} />)
    expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  })

  it('opens as a named dialog and moves the focus to its first control', async () => {
    await setup()
    expect(panel()).toBeInTheDocument()
    expect(field('Panel field')).toHaveFocus()
  })

  it('closes on Escape, returns the focus and then leaves the document', async () => {
    const { user, onDismiss } = await setup()

    await user.keyboard('{Escape}')

    expect(onDismiss.mock.calls).toEqual([['escape']])
    expect(panel()).not.toBeInTheDocument()
    expect(button('Open')).toHaveFocus()
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
    })
  })

  it('returns the focus when a control inside closes it', async () => {
    const { user } = await setup()
    await user.click(button('Close'))
    expect(panel()).not.toBeInTheDocument()
    expect(button('Open')).toHaveFocus()
  })

  it('closes on a press outside, after the focused field has lost the focus', async () => {
    const { user, onDismiss } = await setup()
    const order: string[] = []
    field('Panel field').addEventListener('blur', () => order.push('blur'))
    onDismiss.mockImplementation((reason: string) => order.push(reason))

    await user.click(document.body)

    expect(order).toEqual(['blur', 'pointer'])
    expect(panel()).not.toBeInTheDocument()
  })

  it('leaves the focus on the control that was pressed outside', async () => {
    const { user } = await setup()
    await user.click(button('Before'))
    expect(panel()).not.toBeInTheDocument()
    expect(button('Before')).toHaveFocus()
  })

  it('closes when the focus moves outside', async () => {
    const { onDismiss } = await setup()
    act(() => {
      button('Before').focus()
    })
    expect(onDismiss.mock.calls).toEqual([['focus']])
    expect(button('Before')).toHaveFocus()
  })

  it('keeps Tab inside in both directions', async () => {
    const { user, onDismiss } = await setup()
    await user.tab({ shift: true })
    expect(button('Close')).toHaveFocus()
    await user.tab()
    expect(field('Panel field')).toHaveFocus()
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('stays open while the anchor is used', async () => {
    const { user, onDismiss } = await setup()
    await user.click(field('Anchor field'))
    await user.keyboard('a')
    expect(onDismiss).not.toHaveBeenCalled()
    expect(panel()).toBeInTheDocument()
  })

  it('takes the focus again when it reopens while closing', async () => {
    const { user } = await setup()
    await user.keyboard('{Escape}')
    await user.click(button('Open'))
    expect(panel()).toBeInTheDocument()
    expect(field('Panel field')).toHaveFocus()
  })
})
