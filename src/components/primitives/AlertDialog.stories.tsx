import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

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

function DestructiveConfirmation({ initialOpen }: { initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen)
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
  args: { initialOpen: false },
} satisfies Meta<typeof DestructiveConfirmation>

export default meta
type Story = StoryObj<typeof meta>

export const Destructive: Story = {}

// The dialog renders into the body, so it takes the theme of the page and not of a column.
export const OpenLight: Story = { args: { initialOpen: true }, globals: { theme: 'light' } }

export const OpenDark: Story = { args: { initialOpen: true }, globals: { theme: 'dark' } }
