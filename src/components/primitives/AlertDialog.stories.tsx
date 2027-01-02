import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, screen, userEvent, waitFor } from 'storybook/test'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './AlertDialog'
import { Button } from './Button'

function DestructiveConfirmation() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="destructive"
        onClick={() => {
          setOpen(true)
        }}
      >
        Delete icon
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “Arrow Right”?</AlertDialogTitle>
            <AlertDialogDescription>
              This icon and its shapes will be removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const meta = {
  title: 'Primitives/AlertDialog',
  component: DestructiveConfirmation,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof DestructiveConfirmation>

export default meta
type Story = StoryObj<typeof meta>

export const Destructive: Story = {}

// It ends open and settled, because axe checks the page as the play function leaves it.
const Open: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete icon' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Delete “Arrow Right”?' })
    const backdrop = document.querySelector('[data-slot="alert-dialog-backdrop"]')
    await waitFor(() => expect(dialog).toHaveStyle({ clipPath: 'none' }))
    await waitFor(() => expect(backdrop).toHaveStyle({ opacity: '1' }))
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAccessibleDescription(
      'This icon and its shapes will be removed. This cannot be undone.',
    )
    await expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  },
}

// The dialog renders into the body, so it takes the theme of the page and not of a column.
export const OpenLight: Story = { ...Open, globals: { theme: 'light' } }

export const OpenDark: Story = { ...Open, globals: { theme: 'dark' } }
