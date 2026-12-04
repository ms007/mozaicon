// Composition wrapper for the shadcn AlertDialog primitive (Pattern 2 — see
// docs/ui-primitives.md). Radix already focuses Cancel on open and ignores
// outside clicks. The wrapper adds:
//   - keydown isolation: Escape closes only the dialog, and no key pressed
//     inside it reaches the window-level shortcut / Nudge listeners.
//   - DS chrome: card surface, DS type scale, and Cancel/Action rendered with
//     our forked Button (`default` / `destructive`) instead of shadcn's.
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui'
import type { ComponentProps, KeyboardEvent } from 'react'

import { Button, type ButtonProps } from '@/components/primitives/Button'
import {
  AlertDialogContent as UIAlertDialogContent,
  AlertDialogDescription as UIAlertDialogDescription,
  AlertDialogTitle as UIAlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'

export {
  AlertDialog,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

type ContentProps = ComponentProps<typeof UIAlertDialogContent>

export function AlertDialogContent({
  className,
  onEscapeKeyDown,
  onKeyDown,
  ...props
}: ContentProps) {
  return (
    <UIAlertDialogContent
      className={cn('bg-card text-card-foreground gap-4 p-6 text-base', className)}
      onEscapeKeyDown={(event: globalThis.KeyboardEvent) => {
        // Radix listens on document (capture); stopping here keeps the
        // canvas Escape binding on window from also firing.
        event.stopPropagation()
        onEscapeKeyDown?.(event)
      }}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        event.stopPropagation()
        onKeyDown?.(event)
      }}
      {...props}
    />
  )
}

export function AlertDialogTitle({
  className,
  ...props
}: ComponentProps<typeof UIAlertDialogTitle>) {
  return <UIAlertDialogTitle className={cn('text-lg', className)} {...props} />
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof UIAlertDialogDescription>) {
  return <UIAlertDialogDescription className={cn('text-base', className)} {...props} />
}

type ActionProps = ComponentProps<typeof AlertDialogPrimitive.Action> &
  Pick<ButtonProps, 'variant' | 'size'>

export function AlertDialogAction({ variant = 'destructive', size, ...props }: ActionProps) {
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Action data-slot="alert-dialog-action" {...props} />
    </Button>
  )
}

type CancelProps = ComponentProps<typeof AlertDialogPrimitive.Cancel> &
  Pick<ButtonProps, 'variant' | 'size'>

export function AlertDialogCancel({ variant = 'default', size, ...props }: CancelProps) {
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Cancel data-slot="alert-dialog-cancel" {...props} />
    </Button>
  )
}
