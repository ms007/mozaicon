import { useAtomValue } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { DraftLayer } from '@/features/canvas/DraftLayer'
import { HoverHighlightOverlay } from '@/features/canvas/HoverHighlightOverlay'
import { MarqueeHighlightOverlay } from '@/features/canvas/MarqueeHighlightOverlay'
import { MarqueeOverlay } from '@/features/canvas/MarqueeOverlay'
import { ProtoGrid } from '@/features/canvas/prototype/ProtoGrid'
import { ShapeRenderer } from '@/features/canvas/renderers/ShapeRenderer'
import { SelectionOverlay } from '@/features/canvas/SelectionOverlay'
import { canvasSizeAtom, viewBoxAtom } from '@/store/atoms/canvas'
import { shapeIdsAtom } from '@/store/atoms/project'

const viewBoxStringAtom = selectAtom(viewBoxAtom, (vb) => vb.join(' '))

export function CanvasStage({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  const viewBox = useAtomValue(viewBoxStringAtom)
  const canvasSize = useAtomValue(canvasSizeAtom)
  const shapeIds = useAtomValue(shapeIdsAtom)

  return (
    <svg
      ref={svgRef}
      aria-label="Icon canvas"
      role="img"
      viewBox={viewBox}
      width={canvasSize}
      height={canvasSize}
      className="bg-card block"
      overflow="visible"
    >
      <ProtoGrid />
      {shapeIds.map((id) => (
        <ShapeRenderer key={id} id={id} />
      ))}
      <DraftLayer />
      <HoverHighlightOverlay />
      <MarqueeHighlightOverlay />
      <SelectionOverlay />
      <MarqueeOverlay />
    </svg>
  )
}
