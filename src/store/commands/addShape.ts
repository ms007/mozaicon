import { match } from 'ts-pattern'

import { DEFAULT_CORNERS, normalizeCorners } from '@/lib/geometry/corner-radius'
import { quantizeRectShape } from '@/lib/geometry/quantize'
import { newId } from '@/lib/ids'
import type { DistributiveOmit } from '@/types/distributiveOmit'
import type { RectShape, Shape } from '@/types/shapes'

import { createCommand } from './createCommand'

const DEFAULT_SHAPE_NAMES: Record<Shape['type'], string> = {
  rect: 'Rect',
}

type OptionalField = 'id' | 'name' | 'visible' | 'locked'

type WithOptional<S, K extends keyof S> = DistributiveOmit<S, K> & Partial<Pick<S, K>>

type PayloadOf<S extends Shape> = S extends RectShape
  ? WithOptional<S, OptionalField | 'corners'>
  : WithOptional<S, OptionalField>

export type AddShapePayload = PayloadOf<Shape>

function baseFields(payload: AddShapePayload): Pick<Shape, OptionalField> {
  return {
    id: payload.id ?? newId(),
    name: payload.name ?? DEFAULT_SHAPE_NAMES[payload.type],
    visible: payload.visible ?? true,
    locked: payload.locked ?? false,
  }
}

export function materializeShape(payload: AddShapePayload): Shape {
  return match(payload)
    .returnType<Shape>()
    .with({ type: 'rect' }, ({ corners, ...rest }) => {
      const rect = quantizeRectShape({ ...rest, ...baseFields(payload), corners: DEFAULT_CORNERS })
      return corners
        ? { ...rect, corners: normalizeCorners(corners, rect.width, rect.height) }
        : rect
    })
    .exhaustive()
}

export const addShapeCommand = createCommand<AddShapePayload>('Add shape', (doc, payload) => {
  const shape = materializeShape(payload)
  return {
    icon: { ...doc, shapes: [...doc.shapes, shape] },
    selection: [shape.id],
  }
})
