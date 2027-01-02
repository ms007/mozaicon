import { useAtomValue, useStore } from 'jotai'

import { Button } from '@/components/primitives/Button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/primitives/Tooltip'
import { DesignGrid, SnapGrid } from '@/icons'
import { showDesignGridAtom } from '@/store/atoms/designGrid'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'

import { SHOW_DESIGN_GRID_HINT, SHOW_DESIGN_GRID_LABEL, toggleDesignGrid } from './toggleDesignGrid'
import {
  holdGHint,
  SNAP_TO_PIXEL_GRID_HINT,
  SNAP_TO_PIXEL_GRID_LABEL,
  toggleSnapToPixelGrid,
} from './toggleSnapToPixelGrid'

export function CanvasSettingsBar() {
  const store = useStore()
  const snap = useAtomValue(snapToPixelGridAtom)
  const showDesignGrid = useAtomValue(showDesignGridAtom)

  return (
    <div
      role="toolbar"
      aria-label="Canvas settings"
      className="bg-card inset-ring-border shadow-island absolute inset-x-0 top-1.5 z-(--z-chrome) mx-auto flex w-fit gap-0.5 rounded-full p-1.5 inset-ring-1"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            pressed={snap}
            aria-label={SNAP_TO_PIXEL_GRID_LABEL}
            className="text-muted-foreground hover:text-foreground rounded-full"
            onClick={() => {
              toggleSnapToPixelGrid(store)
            }}
          >
            <SnapGrid className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {SNAP_TO_PIXEL_GRID_LABEL} ({SNAP_TO_PIXEL_GRID_HINT}). {holdGHint(snap)}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            pressed={showDesignGrid}
            aria-label={SHOW_DESIGN_GRID_LABEL}
            className="text-muted-foreground hover:text-foreground rounded-full"
            onClick={() => {
              toggleDesignGrid(store)
            }}
          >
            <DesignGrid className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {SHOW_DESIGN_GRID_LABEL} ({SHOW_DESIGN_GRID_HINT})
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
