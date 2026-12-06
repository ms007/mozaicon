import { render, screen } from '@testing-library/react'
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

function ConfirmDelete({ onConfirm }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(true)
  return (
    <>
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

  it('closes on Escape without the key reaching window listeners', async () => {
    render(<ConfirmDelete />)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(windowKeydown).not.toHaveBeenCalled()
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
