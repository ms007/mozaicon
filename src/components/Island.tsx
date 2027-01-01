import { useAtomValue, useSetAtom } from 'jotai'
import { motion, type MotionStyle } from 'motion/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/primitives/Button'
import { SPRING_LAYOUT } from '@/components/primitives/springs'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/primitives/Tooltip'
import { ExpandPanel, ShrinkPanel } from '@/icons'
import { cn } from '@/lib/utils'
import { shrunkIslandsAtom, toggleIslandAtom } from '@/store/atoms/islands'
import type { IslandId } from '@/types/islands'

const ISLAND_WIDTH = 248
const STRIP_WIDTH = 44

interface IslandProps {
  id: IslandId
  label: string
  title: string
  children: ReactNode
}

export function Island({ id, label, title, children }: IslandProps) {
  const shrunk = useAtomValue(shrunkIslandsAtom).includes(id)
  const toggleIsland = useSetAtom(toggleIslandAtom)
  const action = shrunk ? 'Expand' : 'Shrink'

  return (
    <motion.aside
      aria-label={label}
      initial={false}
      animate={{ width: shrunk ? STRIP_WIDTH : ISLAND_WIDTH }}
      transition={SPRING_LAYOUT}
      style={{ '--island-width': `${String(ISLAND_WIDTH)}px` } as MotionStyle}
      className={cn(
        'bg-card text-card-foreground ring-border absolute top-12 z-10 flex max-h-[calc(100%-3.75rem)] flex-col overflow-clip rounded-3xl shadow-sm ring-1',
        id === 'left' ? 'left-3' : 'right-3',
      )}
    >
      {/* The content keeps the full width and the surface clips it, so nothing reflows while
          the island gets narrower. */}
      <div className="flex h-11 shrink-0 items-center px-3.5" style={{ width: ISLAND_WIDTH }}>
        <p
          className={cn('text-base font-semibold transition-opacity', shrunk && 'opacity-0')}
          aria-hidden={shrunk}
        >
          {title}
        </p>
      </div>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${action} ${title} panel`}
              className="text-muted-foreground absolute top-1.5 right-1.5 rounded-full"
              onClick={() => {
                toggleIsland(id)
              }}
            >
              {shrunk ? <ExpandPanel /> : <ShrinkPanel />}
            </Button>
          </TooltipTrigger>
          <TooltipContent side={id === 'left' ? 'right' : 'left'}>
            {action} panel (both: .)
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <div
        className="relative min-h-0 overflow-y-auto pb-1.5 [scrollbar-width:thin]"
        style={{ width: ISLAND_WIDTH }}
      >
        {children}
      </div>
    </motion.aside>
  )
}
