import { useSetAtom } from 'jotai'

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
import type { IconListItem } from '@/store/atoms/project'
import { deleteIconCommand } from '@/store/commands/iconCommands'

interface DeleteIconDialogProps {
  icon: IconListItem
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeleteIconDialog({ icon, open, onOpenChange }: DeleteIconDialogProps) {
  const deleteIcon = useSetAtom(deleteIconCommand)

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{icon.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            This icon and its shapes will be removed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              deleteIcon(icon.id)
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
