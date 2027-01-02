import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/primitives/AlertDialog'

function ConfirmDelete({
  initialOpen = true,
  onConfirm,
}: {
  initialOpen?: boolean
  onConfirm?: () => void
}) {
  const [open, setOpen] = useState(initialOpen)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
        }}
      >
        Open
      </button>
      <button type="button">Outside</button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “Arrow”?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

describe('AlertDialog', () => {
  const windowKeydown = vi.fn<(event: KeyboardEvent) => void>()

  beforeEach(() => {
    windowKeydown.mockReset()
    window.addEventListener('keydown', windowKeydown)
  })

  afterEach(() => {
    window.removeEventListener('keydown', windowKeydown)
  })

  it('is an alert dialog with a name and a description', () => {
    render(<ConfirmDelete />)
    const dialog = screen.getByRole('alertdialog', { name: 'Delete “Arrow”?' })
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.')
  })

  it('focuses Cancel by default when opened', () => {
    render(<ConfirmDelete />)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('renders the confirm action with the destructive variant', () => {
    render(<ConfirmDelete />)
    expect(screen.getByRole('button', { name: 'Delete' }).getAttribute('data-variant')).toBe(
      'destructive',
    )
  })

  // That the Keyboard Router ignores this Escape is tested in layers.test.tsx.
  it('closes on Escape and then leaves the document', async () => {
    render(<ConfirmDelete />)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', { hidden: true })).toBeNull()
    })
  })

  it.each([
    [
      'Escape',
      async () => {
        await userEvent.keyboard('{Escape}')
      },
    ],
    [
      'Cancel',
      async () => {
        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      },
    ],
  ])('returns the focus on %s', async (_, close) => {
    render(<ConfirmDelete initialOpen={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await close()

    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
  })

  it('keeps Tab inside in both directions', async () => {
    render(<ConfirmDelete />)
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
  })

  it('takes the focus back when it moves outside', () => {
    render(<ConfirmDelete />)
    act(() => {
      screen.getByText('Outside').focus()
    })
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('keeps other keys pressed inside the dialog away from window listeners', async () => {
    render(<ConfirmDelete />)
    await userEvent.keyboard('{Delete}{Control>}z{/Control}')
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(windowKeydown).not.toHaveBeenCalled()
  })

  it('does not dismiss on an outside click', async () => {
    render(<ConfirmDelete />)
    await userEvent.click(screen.getByText('Outside'), { pointerEventsCheck: 0 })
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })

  it('runs the confirm action and closes', async () => {
    const onConfirm = vi.fn()
    render(<ConfirmDelete onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
