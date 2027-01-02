import { useAtomValue } from 'jotai'
import { useRef } from 'react'

import { CanvasStage } from '@/features/canvas/CanvasStage'
import { canvasCursorAtom } from '@/features/canvas/input/activeTool'
import { useCanvasDispatcher } from '@/features/canvas/input/useCanvasDispatcher'
import { ARTBOARD_PADDING } from '@/store/atoms/canvas'

export function Artboard() {
  const artboardRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const cursor = useAtomValue(canvasCursorAtom)
  useCanvasDispatcher(artboardRef, svgRef)

  return (
    <div
      ref={artboardRef}
      className="bg-card rounded-[28px]"
      style={{ padding: ARTBOARD_PADDING, cursor }}
    >
      <CanvasStage svgRef={svgRef} />
    </div>
  )
}
