import { useAtomValue } from 'jotai'
import { useRef } from 'react'

import { CanvasStage } from '@/features/canvas/CanvasStage'
import { canvasCursorAtom } from '@/features/canvas/input/activeTool'
import { useCanvasDispatcher } from '@/features/canvas/input/useCanvasDispatcher'
import { useNudgeKeyboard } from '@/features/canvas/useNudgeKeyboard'

export function Artboard() {
  const artboardRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const cursor = useAtomValue(canvasCursorAtom)
  useCanvasDispatcher(artboardRef, svgRef)
  useNudgeKeyboard()

  return (
    <div
      ref={artboardRef}
      className="bg-card rounded-xl p-[calc(512px/24)]"
      style={cursor ? { cursor } : undefined}
    >
      <CanvasStage svgRef={svgRef} />
    </div>
  )
}
