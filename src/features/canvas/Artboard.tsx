import { useRef } from 'react'

import { CanvasStage } from '@/features/canvas/CanvasStage'
import { useDispatcherProbe } from '@/features/canvas/input/PROTOTYPE_dispatcherProbe'
import { ProbePanel } from '@/features/canvas/input/PROTOTYPE_ProbePanel'
import { useNudgeKeyboard } from '@/features/canvas/useNudgeKeyboard'
import { useToolPointerBridge } from '@/features/canvas/useToolPointerBridge'
import { useToolLifecycle } from '@/features/toolbar/useToolLifecycle'
import { cn } from '@/lib/utils'

export function Artboard() {
  const svgRef = useRef<SVGSVGElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const tool = useToolLifecycle()
  const handlers = useToolPointerBridge(tool, svgRef)
  useNudgeKeyboard()
  useDispatcherProbe(hostRef)

  return (
    <div
      ref={hostRef}
      className={cn('bg-card rounded-xl p-[calc(512px/24)]', tool?.cursorClass)}
      {...handlers}
    >
      <CanvasStage svgRef={svgRef} />
      <ProbePanel />
    </div>
  )
}
