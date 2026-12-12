import { match } from 'ts-pattern'

import { bboxOf } from '@/lib/svg/bbox'
import { chooseRectElement } from '@/lib/svg/rectElement'
import type { Shape } from '@/types/shapes'

interface LayerThumbnailProps {
  shape: Shape
}

const SIZE_PX = 16
// Puts the 1px stroke of the longer side on whole pixels, so it stays sharp and unclipped.
const INSET_PX = 1.5

// SVG draws nothing for a rect with a zero side.
const MIN_SIDE = 1

const OUTLINE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1,
  vectorEffect: 'non-scaling-stroke',
} as const

function withMinSize(shape: Shape): Shape {
  return match(shape)
    .returnType<Shape>()
    .with({ type: 'rect' }, (rect) => ({
      ...rect,
      width: Math.max(MIN_SIDE, rect.width),
      height: Math.max(MIN_SIDE, rect.height),
    }))
    .exhaustive()
}

function renderOutline(shape: Shape) {
  return match(shape)
    .with({ type: 'rect' }, (rect) => {
      const element = chooseRectElement(rect)
      return element.tag === 'path' ? (
        <path d={element.attrs.d} {...OUTLINE} />
      ) : (
        <rect {...element.attrs} {...OUTLINE} />
      )
    })
    .exhaustive()
}

export function LayerThumbnail({ shape }: LayerThumbnailProps) {
  const drawn = withMinSize(shape)
  const bb = bboxOf(drawn)
  const padding = (Math.max(bb.width, bb.height) * INSET_PX) / (SIZE_PX - INSET_PX * 2)
  const vb = [bb.x - padding, bb.y - padding, bb.width + padding * 2, bb.height + padding * 2].join(
    ' ',
  )
  return (
    <svg
      aria-hidden
      className="text-muted-foreground size-4 shrink-0"
      viewBox={vb}
      preserveAspectRatio="xMidYMid meet"
    >
      {renderOutline(drawn)}
    </svg>
  )
}
