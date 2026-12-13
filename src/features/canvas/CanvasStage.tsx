import { useAtomValue } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { DesignGrid } from '@/features/canvas/DesignGrid'
import { DraftLayer } from '@/features/canvas/DraftLayer'
import { HoverHighlightOverlay } from '@/features/canvas/HoverHighlightOverlay'
import { MarqueeHighlightOverlay } from '@/features/canvas/MarqueeHighlightOverlay'
import { MarqueeOverlay } from '@/features/canvas/MarqueeOverlay'
import { PixelGrid } from '@/features/canvas/PixelGrid'
import { ShapeRenderer } from '@/features/canvas/renderers/ShapeRenderer'
import { SelectionOverlay } from '@/features/canvas/SelectionOverlay'
import { CANVAS_SIZE, viewBoxAtom } from '@/store/atoms/canvas'
import { designGridShownAtom } from '@/store/atoms/designGrid'
import { shapeIdsAtom } from '@/store/atoms/project'

const viewBoxStringAtom = selectAtom(viewBoxAtom, (vb) => vb.join(' '))

export function CanvasStage({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  const viewBox = useAtomValue(viewBoxStringAtom)
  const shapeIds = useAtomValue(shapeIdsAtom)
  const designGridShown = useAtomValue(designGridShownAtom)

  return (
    <svg
      ref={svgRef}
      aria-label="Icon canvas"
      role="img"
      viewBox={viewBox}
      width={CANVAS_SIZE}
      height={CANVAS_SIZE}
      className="bg-card block"
      overflow="visible"
    >
      {!designGridShown && <PixelGrid />}
      {shapeIds.map((id) => (
        <ShapeRenderer key={id} id={id} />
      ))}
      <DraftLayer />
      {designGridShown && <DesignGrid />}
      <HoverHighlightOverlay />
      <MarqueeHighlightOverlay />
      <SelectionOverlay />
      <MarqueeOverlay />
    </svg>
  )
}
