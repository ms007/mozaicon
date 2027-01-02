// FORKED from beui: popover, 2027-01-02.
//
// Upstream opens only above or below its trigger and may leave the window. It also keeps
// every closed panel in the document, and draws a liquid neck from the trigger to the panel,
// which would cover the Island in between. Here the panel opens on any side, stays inside the
// window, grows out of the trigger and leaves the document once it has closed.
// The dialog role, `inert`, `useDismiss` and the focus return are upstream's.

import { autoUpdate, computePosition, offset, type Placement, shift } from '@floating-ui/dom'
import { motion } from 'motion/react'
import {
  type ReactNode,
  type RefObject,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { EASE_OUT, SPRING_PANEL } from '@/components/ui/beui/lib/ease'
import { cycleTab, focusFirstIn } from '@/components/ui/beui/lib/focusable'
import { type DismissReason, useDismiss } from '@/components/ui/beui/lib/hooks/use-dismiss'
import { cn } from '@/lib/utils'

const WINDOW_MARGIN = 8

const FADE = { duration: 0.12, ease: EASE_OUT }

const PANEL_VARIANTS = {
  open: { opacity: 1, scale: 1, transition: { ...SPRING_PANEL, opacity: FADE } },
  closed: { opacity: 0, scale: 0.8, transition: FADE },
}

export type PopoverDismissReason = DismissReason

type PopoverProps = {
  open: boolean
  /** Escape, a press outside, or focus that moves outside. The owner sets `open` to false. */
  onDismiss: (reason: PopoverDismissReason) => void
  /** What the panel opens beside. It counts as inside for presses and focus. */
  anchorRef: RefObject<HTMLElement | null>
  /** Takes the focus when the panel closes, and is the point the panel grows out of. */
  returnFocusRef: RefObject<HTMLElement | null>
  placement?: Placement
  sideOffset?: number
  'aria-label': string
  className?: string
  children: ReactNode
}

export function Popover({
  open,
  onDismiss,
  anchorRef,
  returnFocusRef,
  placement = 'bottom',
  sideOffset = 8,
  'aria-label': ariaLabel,
  className,
  children,
}: PopoverProps) {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const positionerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const positioner = positionerRef.current
    if (!mounted || !anchor || !positioner) return
    return autoUpdate(anchor, positioner, () => {
      void computePosition(anchor, positioner, {
        strategy: 'fixed',
        placement,
        middleware: [offset(sideOffset), shift({ padding: WINDOW_MARGIN, crossAxis: true })],
      }).then(({ x, y }) => {
        positioner.style.transform = `translate(${String(Math.floor(x))}px, ${String(Math.floor(y))}px)`
        const source = (returnFocusRef.current ?? anchor).getBoundingClientRect()
        const originX = source.left + source.width / 2 - x
        const originY = source.top + source.height / 2 - y
        positioner.style.setProperty(
          '--popover-origin',
          `${String(originX)}px ${String(originY)}px`,
        )
      })
    })
  }, [mounted, anchorRef, returnFocusRef, placement, sideOffset])

  const holdsFocus = (...areas: (HTMLElement | null)[]) =>
    areas.some((area) => area?.contains(document.activeElement))
  const returnFocus = () => returnFocusRef.current?.focus({ preventScroll: true })

  useDismiss(
    open,
    (reason) => {
      // A field commits its text on blur, so it has to lose the focus before the owner closes.
      if (reason === 'pointer' && holdsFocus(panelRef.current, anchorRef.current)) returnFocus()
      onDismiss(reason)
    },
    panelRef,
    { focusOutside: true, ignore: (target) => Boolean(anchorRef.current?.contains(target)) },
  )

  const followOpen = useEffectEvent(() => {
    if (open) focusFirstIn(panelRef.current)
    else if (holdsFocus(panelRef.current)) returnFocus()
  })
  useLayoutEffect(() => {
    followOpen()
  }, [open])

  if (!mounted) return null

  return createPortal(
    <div ref={positionerRef} className="fixed top-0 left-0 z-50 w-max">
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-label={ariaLabel}
        aria-hidden={!open}
        inert={!open}
        tabIndex={-1}
        data-slot="popover"
        variants={PANEL_VARIANTS}
        initial="closed"
        animate={open ? 'open' : 'closed'}
        onKeyDown={(event) => {
          cycleTab(event.nativeEvent, panelRef.current)
        }}
        onAnimationComplete={(variant) => {
          if (variant === 'closed') setMounted(false)
        }}
        style={{
          transformOrigin: 'var(--popover-origin)',
          maxHeight: `calc(100vh - ${String(2 * WINDOW_MARGIN)}px)`,
        }}
        className={cn(
          'bg-popover text-popover-foreground ring-border overflow-y-auto rounded-3xl p-3.5 shadow-md ring-1 outline-none',
          className,
        )}
      >
        {children}
      </motion.div>
    </div>,
    document.body,
  )
}
