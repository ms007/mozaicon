// FORKED from beui: center-morph-modal, 2027-01-02.
//
// Upstream is a `dialog` with an `aria-label`, a close button and a backdrop that closes it, and
// it takes 430ms to unfold. Here it is an `alertdialog` named by its title and described by its
// text. Only Cancel, the action and Escape close it, and it unfolds within our 250ms limit.
// A key pressed inside reaches neither the shortcuts nor the active tool.
// Upstream's scroll lock is left out, because the page doesn't scroll.
// The unfolding from the centre and `useFocusTrap` are upstream's.

import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { type ComponentProps, createContext, type ReactNode, use, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

import { Button, type ButtonProps } from '@/components/primitives/Button'
import { EASE_OUT } from '@/components/ui/beui/lib/ease'
import { useFocusTrap } from '@/components/ui/beui/lib/hooks/use-focus-trap'
import { cn } from '@/lib/utils'

// 24px is the rounded-3xl of the panel.
const FOLDED_CLIP = 'inset(48% 48% 48% 48% round 24px)'
const OPEN_CLIP = 'inset(0% 0% 0% 0% round 24px)'

const UNFOLD_EASE = [0.2, 0, 0.2, 1] as const
const UNFOLD = { duration: 0.25, ease: UNFOLD_EASE }
const FOLD = { duration: 0.18, ease: UNFOLD_EASE }
const FADE_IN = { duration: 0.2, ease: EASE_OUT }
const FADE_OUT = { duration: 0.15, ease: EASE_OUT }

type AlertDialogContextValue = {
  open: boolean
  close: () => void
  titleId: string
  descriptionId: string
}

const AlertDialogContext = createContext<AlertDialogContextValue | null>(null)

function useAlertDialog() {
  const context = use(AlertDialogContext)
  if (!context) throw new Error('The parts of an AlertDialog must be inside <AlertDialog>')
  return context
}

type AlertDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

export function AlertDialog({ open, onOpenChange, children }: AlertDialogProps) {
  const id = useId()
  const close = () => {
    onOpenChange(false)
  }
  return (
    <AlertDialogContext
      value={{ open, close, titleId: `${id}-title`, descriptionId: `${id}-description` }}
    >
      {children}
    </AlertDialogContext>
  )
}

type AlertDialogContentProps = {
  className?: string
  /** Needs a title and a description. The first control gets the focus, so Cancel comes first. */
  children: ReactNode
}

export function AlertDialogContent(props: AlertDialogContentProps) {
  const { open } = useAlertDialog()
  return createPortal(
    <AnimatePresence>{open && <AlertDialogPanel {...props} />}</AnimatePresence>,
    document.body,
  )
}

function AlertDialogPanel({ className, children }: AlertDialogContentProps) {
  const { close, titleId, descriptionId } = useAlertDialog()
  const isPresent = useIsPresent()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(isPresent, panelRef, { onEscape: close })

  return (
    <div
      role="presentation"
      aria-hidden={!isPresent}
      inert={!isPresent}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <motion.div
        aria-hidden
        data-slot="alert-dialog-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: FADE_IN }}
        exit={{ opacity: 0, transition: FADE_OUT }}
        // A press here would move the focus to the body, and with it every key to the shortcuts.
        onMouseDown={(event) => {
          event.preventDefault()
        }}
        className="absolute inset-0 bg-black/50"
      />
      {/* The shadow sits outside the clipped panel, so it follows the unfolding outline.
          A press beside that outline goes through to the backdrop. */}
      <div className="pointer-events-none relative flex max-h-full w-full max-w-xs drop-shadow-2xl">
        <motion.div
          ref={panelRef}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          tabIndex={-1}
          data-slot="alert-dialog"
          initial={{ clipPath: FOLDED_CLIP }}
          // axe skips the colours of a clipped element, so the clip goes once the panel is open.
          animate={{
            clipPath: OPEN_CLIP,
            transition: UNFOLD,
            transitionEnd: { clipPath: 'none' },
          }}
          exit={{ clipPath: FOLDED_CLIP, transition: FOLD }}
          onKeyDown={(event) => {
            // useFocusTrap listens for these two on document. The Keyboard Router leaves the
            // Escape of an open layer alone and has no use for Tab.
            if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation()
          }}
          className={cn(
            'bg-card text-card-foreground border-border pointer-events-auto grid w-full gap-4 overflow-y-auto rounded-3xl border p-6 text-base outline-none',
            className,
          )}
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}

export function AlertDialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('grid gap-1.5 text-center', className)} {...props} />
}

export function AlertDialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('grid grid-cols-2 gap-2', className)} {...props} />
}

export function AlertDialogTitle({
  className,
  children,
  ...props
}: Omit<ComponentProps<'h2'>, 'id'>) {
  const { titleId } = useAlertDialog()
  return (
    <h2 id={titleId} className={cn('text-lg font-semibold', className)} {...props}>
      {children}
    </h2>
  )
}

export function AlertDialogDescription({ className, ...props }: Omit<ComponentProps<'p'>, 'id'>) {
  const { descriptionId } = useAlertDialog()
  return (
    <p id={descriptionId} className={cn('text-muted-foreground text-base', className)} {...props} />
  )
}

function ClosingButton({ onClick, ...props }: ButtonProps) {
  const { close } = useAlertDialog()
  return (
    <Button
      onClick={(event) => {
        onClick?.(event)
        close()
      }}
      {...props}
    />
  )
}

export function AlertDialogAction({ variant = 'destructive', ...props }: ButtonProps) {
  return <ClosingButton variant={variant} {...props} />
}

export function AlertDialogCancel(props: ButtonProps) {
  return <ClosingButton {...props} />
}
