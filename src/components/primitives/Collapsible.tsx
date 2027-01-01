// FORKED from beui: collapsible, 2027-01-01.
//
// Upstream sets the new height at once and moves the content there with motion's layout
// projection. An Island takes its final height in the first frame then, and cuts off the
// sections that are still moving up. Here the real height animates, so the Island follows.
// Roles, ARIA attributes, `inert` and the focus return are upstream's.

import { type HTMLMotionProps, motion } from 'motion/react'
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'

import { EASE_OUT, SPRING_LAYOUT } from '@/components/ui/beui/lib/ease'
import { Chevron } from '@/icons'
import { cn } from '@/lib/utils'

type CollapsibleContextValue = {
  open: boolean
  toggle: () => void
  contentId: string
  triggerId: string
  triggerRef: RefObject<HTMLButtonElement | null>
}

const CollapsibleContext = createContext<CollapsibleContextValue | null>(null)

function useCollapsible(component: string) {
  const context = useContext(CollapsibleContext)
  if (!context) throw new Error(`${component} must be used within <Collapsible>`)
  return context
}

/**
 * For an overlay that is opened from the content and has to close with it: `onFold` runs
 * when the content folds. Returns null outside a Collapsible.
 */
export function useEnclosingCollapsible(onFold: () => void) {
  const context = useContext(CollapsibleContext)
  const folded = context?.open === false
  const handleFold = useEffectEvent(onFold)
  useEffect(() => {
    if (folded) handleFold()
  }, [folded])
  return context
}

type CollapsibleProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  triggerRef: RefObject<HTMLButtonElement | null>
  children: ReactNode
}

export function Collapsible({ open, onOpenChange, triggerRef, children }: CollapsibleProps) {
  const id = useId()
  const context = useMemo(
    () => ({
      open,
      toggle: () => {
        onOpenChange(!open)
      },
      contentId: `${id}-content`,
      triggerId: `${id}-trigger`,
      triggerRef,
    }),
    [id, onOpenChange, open, triggerRef],
  )

  return <CollapsibleContext value={context}>{children}</CollapsibleContext>
}

export function CollapsibleTrigger({
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'id' | 'ref' | 'onClick'>) {
  const { open, toggle, contentId, triggerId, triggerRef } = useCollapsible('CollapsibleTrigger')
  return (
    <button
      {...props}
      ref={triggerRef}
      id={triggerId}
      type="button"
      aria-expanded={open}
      aria-controls={contentId}
      data-slot="collapsible-trigger"
      onClick={toggle}
      className={cn(
        'hover:bg-accent focus-visible:ring-ring cursor-pointer rounded-full text-left transition-colors outline-none focus-visible:ring-2',
        className,
      )}
    />
  )
}

type CollapsibleContentProps = Pick<HTMLMotionProps<'div'>, 'onAnimationComplete'> & {
  /** Classes for the content inside the clipping wrapper. Padding belongs here. */
  className?: string
  children: ReactNode
}

export function CollapsibleContent({
  className,
  children,
  onAnimationComplete,
}: CollapsibleContentProps) {
  const { open, contentId, triggerId, triggerRef } = useCollapsible('CollapsibleContent')
  const contentRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open && contentRef.current?.contains(document.activeElement)) {
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [open, triggerRef])

  return (
    <motion.div
      ref={contentRef}
      id={contentId}
      role="region"
      aria-labelledby={triggerId}
      aria-hidden={!open}
      inert={!open}
      data-slot="collapsible-content"
      initial={false}
      animate={{ height: open ? 'auto' : 0 }}
      transition={SPRING_LAYOUT}
      onAnimationComplete={onAnimationComplete}
      className="overflow-hidden"
    >
      <motion.div
        initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ duration: open ? 0.18 : 0.12, ease: EASE_OUT }}
        className={cn('flow-root', className)}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

export function CollapsibleIndicator({ className }: { className?: string }) {
  const { open } = useCollapsible('CollapsibleIndicator')
  return (
    <motion.span
      aria-hidden="true"
      data-slot="collapsible-indicator"
      initial={false}
      animate={{ rotate: open ? 180 : 0 }}
      transition={SPRING_LAYOUT}
      className={cn('text-muted-foreground inline-flex items-center justify-center', className)}
    >
      <Chevron />
    </motion.span>
  )
}
