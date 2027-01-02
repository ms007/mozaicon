import { useAtomValue, useSetAtom } from 'jotai'
import { motion, type MotionStyle } from 'motion/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/primitives/Button'
import { SPRING_LAYOUT } from '@/components/primitives/springs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/primitives/Tooltip'
import { PanelLeft, PanelRight } from '@/icons'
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
        'bg-card text-card-foreground inset-ring-border shadow-island absolute top-16 z-10 flex max-h-[calc(100%-4.75rem)] flex-col overflow-clip rounded-3xl inset-ring-1',
        id === 'left' ? 'left-3' : 'right-3',
      )}
    >
      {/* The content keeps the full width and the surface clips it, so nothing reflows while
          the island gets narrower. */}
      <div
        className="border-border flex h-11 shrink-0 items-center border-b px-3.5"
        style={{ width: ISLAND_WIDTH }}
      >
        <p
          className={cn('text-md font-semibold transition-opacity', shrunk && 'opacity-0')}
          aria-hidden={shrunk}
        >
          {title}
        </p>
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`${action} ${title} panel`}
            className="text-muted-foreground absolute top-1.5 right-1.5"
            onClick={() => {
              toggleIsland(id)
            }}
          >
            {id === 'left' ? (
              <PanelLeft className="size-3.5" />
            ) : (
              <PanelRight className="size-3.5" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side={id === 'left' ? 'right' : 'left'}>
          {action} panel (both: .)
        </TooltipContent>
      </Tooltip>
      <div
        className="relative min-h-0 overflow-y-auto py-1.5 [scrollbar-width:thin]"
        style={{ width: ISLAND_WIDTH }}
      >
        {children}
      </div>
    </motion.aside>
  )
}
