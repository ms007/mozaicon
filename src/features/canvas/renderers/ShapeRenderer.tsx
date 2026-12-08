import { type PrimitiveAtom, useAtomValue } from 'jotai'

import { lockedPassthrough } from '@/features/canvas/input/PROTOTYPE_dispatcherProbe'
import { useShapeInteraction } from '@/features/canvas/useShapeInteraction'
import { shapeToElement } from '@/lib/svg/shapeElement'
import { moveDraftForShapeAtom } from '@/store/atoms/gestures/move'
import { nudgeDraftForShapeAtom } from '@/store/atoms/gestures/nudge'
import { paintPreviewDraftForShapeAtom } from '@/store/atoms/gestures/paintPreview'
import { resizeDraftForShapeAtom } from '@/store/atoms/resize-draft'
import type { Shape } from '@/types/shapes'

import { ElementPrinter } from './ElementPrinter'

type ShapeRendererProps =
  | { shapeAtom: PrimitiveAtom<Shape>; shape?: never }
  | { shape: Shape; shapeAtom?: never }

export function ShapeRenderer(props: ShapeRendererProps) {
  if (props.shapeAtom) {
    return <AtomShapeRenderer shapeAtom={props.shapeAtom} />
  }
  return <ValueShapeRenderer shape={props.shape} />
}

function AtomShapeRenderer({ shapeAtom }: { shapeAtom: PrimitiveAtom<Shape> }) {
  const shape = useAtomValue(shapeAtom)
  const draftGeo = useAtomValue(resizeDraftForShapeAtom(shape.id))
  const paintDraft = useAtomValue(paintPreviewDraftForShapeAtom(shape.id))
  const moveOffset = useAtomValue(moveDraftForShapeAtom(shape.id))
  const nudgeOffset = useAtomValue(nudgeDraftForShapeAtom(shape.id))
  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } = useShapeInteraction(
    shape.id,
  )

  if (!shape.visible) return null

  let rendered = draftGeo ? { ...shape, ...draftGeo } : shape
  if (paintDraft) {
    rendered = { ...rendered, ...paintDraft }
  }
  const totalDx = (moveOffset?.dx ?? 0) + (nudgeOffset?.dx ?? 0)
  const totalDy = (moveOffset?.dy ?? 0) + (nudgeOffset?.dy ?? 0)
  const transform =
    totalDx !== 0 || totalDy !== 0 ? `translate(${String(totalDx)} ${String(totalDy)})` : undefined

  return (
    <g
      data-hit="shape"
      data-id={shape.id}
      pointerEvents={lockedPassthrough && shape.locked ? 'none' : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      transform={transform}
    >
      <ValueShapeRenderer shape={rendered} />
    </g>
  )
}

function ValueShapeRenderer({ shape }: { shape: Shape }) {
  return <ElementPrinter element={shapeToElement(shape)} />
}
