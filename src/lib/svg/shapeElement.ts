import { match } from 'ts-pattern'

import type { Icon, Shape, ShapeBase } from '@/types/shapes'

import { chooseRectElement } from './rectElement'

// No-fill shapes (fill omitted or explicitly 'none') export as fill="none".
// Omitting the attribute is not an option: SVG's initial `fill` is black, so a
// missing attribute would render a black fill instead of a stroke-only shape.
export const NO_FILL = 'none'

export interface PaintAttrs {
  fill: string
  stroke?: string
  strokeWidth?: number
}

export function shapePaintAttrs(shape: ShapeBase): PaintAttrs {
  const fill = shape.fill === undefined || shape.fill === 'none' ? NO_FILL : shape.fill
  if (shape.stroke === undefined || shape.stroke === 'none') return { fill }
  return { fill, stroke: shape.stroke, strokeWidth: shape.strokeWidth }
}

export interface RectElementAttrs {
  x: number
  y: number
  width: number
  height: number
  rx?: number
  fill: string
  stroke?: string
  strokeWidth?: number
}

export interface PathElementAttrs {
  d: string
  fill: string
  stroke?: string
  strokeWidth?: number
}

export type ShapeElement =
  | { tag: 'rect'; attrs: RectElementAttrs }
  | { tag: 'path'; attrs: PathElementAttrs }

export function shapeToElement(shape: Shape): ShapeElement {
  return match(shape)
    .returnType<ShapeElement>()
    .with({ type: 'rect' }, (rect) => {
      const el = chooseRectElement(rect)
      const paint = shapePaintAttrs(rect)
      if (el.tag === 'path') {
        return { tag: 'path', attrs: { ...el.attrs, ...paint } }
      }
      return { tag: 'rect', attrs: { ...el.attrs, ...paint } }
    })
    .exhaustive()
}

export function iconElements(doc: Icon): ShapeElement[] {
  return doc.shapes.filter((s) => s.visible).map(shapeToElement)
}
