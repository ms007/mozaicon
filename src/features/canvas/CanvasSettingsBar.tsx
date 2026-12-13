import { useAtomValue, useStore } from 'jotai'

import { Button } from '@/components/primitives/Button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/primitives/Tooltip'
import { SnapGrid } from '@/icons'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'

import {
  holdGHint,
  SNAP_TO_PIXEL_GRID_HINT,
  SNAP_TO_PIXEL_GRID_LABEL,
  toggleSnapToPixelGrid,
} from './toggleSnapToPixelGrid'

export function CanvasSettingsBar() {
  const store = useStore()
  const snap = useAtomValue(snapToPixelGridAtom)

  return (
    <div
      role="toolbar"
      aria-label="Canvas settings"
      className="bg-card border-border absolute top-3 left-3 z-10 flex gap-0.5 rounded-lg border p-1.5"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            pressed={snap}
            aria-label={SNAP_TO_PIXEL_GRID_LABEL}
            className="text-muted-foreground hover:text-foreground"
            onClick={() => {
              toggleSnapToPixelGrid(store)
            }}
          >
            <SnapGrid />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {SNAP_TO_PIXEL_GRID_LABEL} ({SNAP_TO_PIXEL_GRID_HINT}). {holdGHint(snap)}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
