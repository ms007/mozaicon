import { useAtomValue, useSetAtom } from 'jotai'
import { frame } from 'motion/react'
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleIndicator,
  CollapsibleTrigger,
} from '@/components/primitives/Collapsible'
import { cn } from '@/lib/utils'
import {
  foldedSectionsAtom,
  openSectionAtom,
  shrunkIslandsAtom,
  toggleSectionAtom,
} from '@/store/atoms/islands'
import { ISLAND_OF_SECTION, type SectionId } from '@/types/islands'

const HIGHLIGHT_MS = 900

interface PanelSectionProps {
  id: SectionId
  title: string
  icon: ReactNode
  /** The section's current value, shown in the title row while it is folded. */
  summary?: ReactNode
  children: ReactNode
  headerAction?: ReactNode
}

export function PanelSection({
  id,
  title,
  icon,
  summary,
  children,
  headerAction,
}: PanelSectionProps) {
  const shrunk = useAtomValue(shrunkIslandsAtom).includes(ISLAND_OF_SECTION[id])
  const folded = useAtomValue(foldedSectionsAtom).includes(id)
  const toggleSection = useSetAtom(toggleSectionAtom)
  const openSection = useSetAtom(openSectionAtom)
  const summaryId = useId()
  const sectionRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLButtonElement>(null)
  const actionRef = useRef<HTMLDivElement>(null)
  const [highlighted, setHighlighted] = useState(false)

  useEffect(() => {
    if (!highlighted) return
    const timer = setTimeout(() => {
      setHighlighted(false)
    }, HIGHLIGHT_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [highlighted])

  useLayoutEffect(() => {
    if (shrunk && actionRef.current?.contains(document.activeElement)) titleRef.current?.focus()
  }, [shrunk])

  const handleOpenChange = () => {
    if (shrunk) {
      openSection(id)
      setHighlighted(true)
    } else {
      toggleSection(id)
    }
  }

  const fade = cn('transition-opacity', shrunk && 'opacity-0')

  return (
    <section
      ref={sectionRef}
      data-highlighted={highlighted || undefined}
      className="relative px-1.5 py-px"
    >
      <Collapsible open={!shrunk && !folded} onOpenChange={handleOpenChange} triggerRef={titleRef}>
        <div
          className="grid items-center"
          style={{ gridTemplateColumns: 'minmax(0, 1fr) 32px 24px' }}
        >
          <h2 className="col-span-full row-start-1">
            <CollapsibleTrigger
              aria-label={title}
              aria-describedby={folded && summary != null ? summaryId : undefined}
              className={cn('group/title relative block h-8', shrunk ? 'w-8' : 'w-full')}
            >
              <span
                aria-hidden="true"
                className="text-muted-foreground group-hover/title:text-foreground flex size-8 items-center justify-center transition-colors"
              >
                {icon}
              </span>
              {/* A fixed width, so nothing in the row moves while the trigger narrows to its icon. */}
              <span
                className={cn(
                  'absolute inset-y-0 left-8 flex w-[calc(var(--island-width)-var(--island-strip-width))] items-center gap-1.5 pl-1',
                  fade,
                )}
              >
                <span className="text-md font-semibold">{title}</span>
                {folded && (
                  <span
                    id={summaryId}
                    className={cn(
                      'text-muted-foreground text-md flex min-w-0 items-center gap-1.5 truncate',
                      headerAction != null && 'mr-8',
                    )}
                  >
                    {summary}
                  </span>
                )}
                <CollapsibleIndicator className="ml-auto h-8 w-6 shrink-0" />
              </span>
            </CollapsibleTrigger>
          </h2>
          {headerAction != null && (
            <div
              ref={actionRef}
              inert={shrunk}
              className={cn('relative col-start-2 row-start-1 flex justify-center', fade)}
            >
              {headerAction}
            </div>
          )}
        </div>
        <CollapsibleContent
          className="px-1 pt-0.5 pb-2.5"
          onAnimationComplete={() => {
            if (!highlighted) return
            // Under reduced motion this runs before motion has written the new heights.
            frame.postRender(() => {
              sectionRef.current?.scrollIntoView({ block: 'nearest' })
            })
          }}
        >
          {children}
        </CollapsibleContent>
      </Collapsible>
      <span
        aria-hidden="true"
        className={cn(
          'border-primary pointer-events-none absolute inset-x-0.5 inset-y-0 rounded-2xl border-2 transition-opacity',
          !highlighted && 'opacity-0',
        )}
      />
    </section>
  )
}
