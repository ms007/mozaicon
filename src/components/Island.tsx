import { useAtomValue, useSetAtom } from 'jotai'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/primitives/Button'
import { SPRING_LAYOUT } from '@/components/primitives/transitions'
import { PanelLeft, PanelRight } from '@/icons'
import { cn } from '@/lib/utils'
import { shrunkIslandsAtom, toggleIslandAtom } from '@/store/atoms/islands'
import type { IslandId } from '@/types/islands'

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
      animate={{ width: shrunk ? 'var(--island-strip-width)' : 'var(--island-width)' }}
      transition={SPRING_LAYOUT}
      className={cn(
        'bg-card text-card-foreground inset-ring-border shadow-island absolute top-(--island-top) z-(--z-chrome) flex max-h-[calc(100%-var(--island-top)-var(--island-inset))] flex-col overflow-clip rounded-3xl inset-ring-1',
        id === 'left' ? 'left-(--island-inset)' : 'right-(--island-inset)',
      )}
    >
      {/* The content keeps the full width and the surface clips it, so nothing reflows while
          the island gets narrower. */}
      <div className="border-border flex h-11 w-(--island-width) shrink-0 items-center border-b px-3.5">
        <p
          className={cn('text-md font-semibold transition-opacity', shrunk && 'opacity-0')}
          aria-hidden={shrunk}
        >
          {title}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${action} ${title} panel`}
        className="text-muted-foreground absolute top-1.5 right-1.5"
        onClick={() => {
          toggleIsland(id)
        }}
      >
        {id === 'left' ? <PanelLeft className="size-3.5" /> : <PanelRight className="size-3.5" />}
      </Button>
      <div className="relative min-h-0 w-(--island-width) overflow-y-auto py-1.5 [scrollbar-width:thin]">
        {children}
      </div>
    </motion.aside>
  )
}
