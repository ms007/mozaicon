import { match } from 'ts-pattern'

import type { ShapeElement } from '@/lib/svg/shapeElement'

export function ElementPrinter({ element }: { element: ShapeElement }) {
  return match(element)
    .with({ tag: 'rect' }, ({ attrs }) => <rect {...attrs} />)
    .with({ tag: 'path' }, ({ attrs }) => <path {...attrs} />)
    .exhaustive()
}
