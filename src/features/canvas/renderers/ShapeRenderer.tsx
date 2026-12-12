import { useAtomValue } from 'jotai'

import { shapeToElement } from '@/lib/svg/shapeElement'
import { renderedShapeAtom } from '@/store/atoms/gestures/registry'
import type { Shape } from '@/types/shapes'

import { ElementPrinter } from './ElementPrinter'

type ShapeRendererProps = { id: string; shape?: never } | { shape: Shape; id?: never }

export function ShapeRenderer(props: ShapeRendererProps) {
  if (props.id !== undefined) {
    return <StoredShapeRenderer id={props.id} />
  }
  return <ValueShapeRenderer shape={props.shape} />
}

function StoredShapeRenderer({ id }: { id: string }) {
  const rendered = useAtomValue(renderedShapeAtom(id))

  if (!rendered?.shape.visible) return null

  const { shape, offset } = rendered
  const transform =
    offset && (offset.dx !== 0 || offset.dy !== 0)
      ? `translate(${String(offset.dx)} ${String(offset.dy)})`
      : undefined

  return (
    <g
      data-hit="shape"
      data-id={shape.id}
      pointerEvents={shape.locked ? 'none' : undefined}
      transform={transform}
    >
      <ValueShapeRenderer shape={shape} />
    </g>
  )
}

function ValueShapeRenderer({ shape }: { shape: Shape }) {
  return <ElementPrinter element={shapeToElement(shape)} />
}
