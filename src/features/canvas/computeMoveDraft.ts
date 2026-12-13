import { snapDragPoint } from '@/lib/geometry/snap'
import type { Vec2 } from '@/lib/geometry/vec2'
import { quantize } from '@/lib/util/number'

type Delta = { dx: number; dy: number }

function quantizeDelta(value: number): number {
  return quantize(value) + 0
}

function lockAxis({ dx, dy }: Delta, horizontal: boolean): Delta {
  return horizontal ? { dx, dy: 0 } : { dx: 0, dy }
}

// With a snap reference, the axis lock is chosen on the raw delta: rounding
// can change which axis is larger.
export function computeMoveDraft(
  startPoint: Vec2,
  currentPoint: Vec2,
  shift: boolean,
  snapReference: Vec2 | null = null,
): Delta {
  if (snapReference === null) {
    const dx = quantizeDelta(currentPoint.x - startPoint.x)
    const dy = quantizeDelta(currentPoint.y - startPoint.y)
    return shift ? lockAxis({ dx, dy }, Math.abs(dx) >= Math.abs(dy)) : { dx, dy }
  }
  const snapped = snapDragPoint(snapReference, startPoint, currentPoint)
  const delta = {
    dx: quantizeDelta(snapped.x - startPoint.x),
    dy: quantizeDelta(snapped.y - startPoint.y),
  }
  if (!shift) return delta
  const raw = { x: currentPoint.x - startPoint.x, y: currentPoint.y - startPoint.y }
  return lockAxis(delta, Math.abs(raw.x) >= Math.abs(raw.y))
}
