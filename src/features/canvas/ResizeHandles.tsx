import { atom, useAtomValue } from 'jotai'
import { match } from 'ts-pattern'

import type { Rect } from '@/lib/geometry/rect'
import { viewBoxScaleAtom } from '@/store/atoms/canvas'
import { activeGestureAtom, displayedSelectionBboxAtom } from '@/store/atoms/gestures/registry'

import { RESIZE_CURSOR } from './resizeCursors'

const handlesInertAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  if (gesture === null) return false
  return (
    match(gesture)
      .with({ kind: 'move' }, { kind: 'marquee' }, () => true)
      // A nudge runs on keys and does not own the pointer.
      .with({ kind: 'nudge' }, { kind: 'resize' }, { kind: 'draw' }, () => false)
      .exhaustive()
  )
})

function handlePositions(bbox: Rect) {
  const { x, y, width, height } = bbox
  const mx = x + width / 2
  const my = y + height / 2
  const ex = x + width
  const ey = y + height

  return [
    { pos: 'nw' as const, cx: x, cy: y },
    { pos: 'n' as const, cx: mx, cy: y },
    { pos: 'ne' as const, cx: ex, cy: y },
    { pos: 'e' as const, cx: ex, cy: my },
    { pos: 'se' as const, cx: ex, cy: ey },
    { pos: 's' as const, cx: mx, cy: ey },
    { pos: 'sw' as const, cx: x, cy: ey },
    { pos: 'w' as const, cx: x, cy: my },
  ]
}

export function ResizeHandles() {
  const bbox = useAtomValue(displayedSelectionBboxAtom)
  const viewBoxScale = useAtomValue(viewBoxScaleAtom)
  const isInert = useAtomValue(handlesInertAtom)

  if (!bbox) return null

  const visualRadius = 4 / viewBoxScale
  const hitRadius = visualRadius * 2

  return (
    <g data-testid="resize-handles">
      {handlePositions(bbox).map(({ pos, cx, cy }) => (
        <g key={pos}>
          <circle
            data-handle={pos}
            cx={cx}
            cy={cy}
            r={visualRadius}
            className="fill-background stroke-primary stroke-2"
            vectorEffect="non-scaling-stroke"
            style={{ cursor: RESIZE_CURSOR[pos] }}
            pointerEvents="none"
          />
          <circle
            data-hit="handle"
            data-handle-hit={pos}
            cx={cx}
            cy={cy}
            r={hitRadius}
            fill="transparent"
            style={{ cursor: RESIZE_CURSOR[pos] }}
            pointerEvents={isInert ? 'none' : 'auto'}
          />
        </g>
      ))}
    </g>
  )
}
