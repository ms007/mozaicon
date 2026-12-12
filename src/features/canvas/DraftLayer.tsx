import { useAtomValue } from 'jotai'

import { draftShapeAtom } from './draftShape'
import { ShapeRenderer } from './renderers/ShapeRenderer'

export function DraftLayer() {
  const draft = useAtomValue(draftShapeAtom)
  if (!draft) return null
  return <ShapeRenderer shape={draft} />
}
