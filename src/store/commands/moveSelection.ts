import { quantizeShape } from '@/lib/geometry/quantize'
import { translateShape } from '@/lib/geometry/translate'
import type { Icon } from '@/types/shapes'

import { createCommand } from './createCommand'

export type MoveSelectionPayload = {
  ids: string[]
  dx: number
  dy: number
}

export type SelectAndMovePayload = MoveSelectionPayload & {
  selection: string[]
}

function translateIcon(doc: Icon, { ids, dx, dy }: MoveSelectionPayload): Icon | undefined {
  if (ids.length === 0) return undefined
  if (dx === 0 && dy === 0) return undefined

  const idSet = new Set(ids)
  const nextShapes = doc.shapes.map((shape) =>
    idSet.has(shape.id) ? quantizeShape(translateShape(shape, dx, dy)) : shape,
  )

  const changed = nextShapes.some((s, i) => s !== doc.shapes[i])
  return changed ? { ...doc, shapes: nextShapes } : undefined
}

export const moveSelectionCommand = createCommand<MoveSelectionPayload>(
  'Move selection',
  (doc, payload) => ({ icon: translateIcon(doc, payload) }),
)

export const selectAndMoveCommand = createCommand<SelectAndMovePayload>(
  'Select and move',
  (doc, payload) => ({ icon: translateIcon(doc, payload), selection: payload.selection }),
)
