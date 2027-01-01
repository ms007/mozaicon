import type { Icon, Shape } from '@/types/shapes'

import { quantizeShape } from './quantize'
import { shapeEqual } from './shapeEqual'

export function replaceShapes(icon: Icon, overrides: Record<string, Shape>): Icon {
  const shapes = icon.shapes.map((stored) => {
    const override = overrides[stored.id] as Shape | undefined
    if (!override) return stored
    const next = quantizeShape(override)
    return shapeEqual(stored, next) ? stored : next
  })

  const changed = shapes.some((s, i) => s !== icon.shapes[i])
  return changed ? { ...icon, shapes } : icon
}
