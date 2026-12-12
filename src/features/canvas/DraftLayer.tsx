import { atom, useAtomValue } from 'jotai'

import { activeGestureAtom } from '@/store/atoms/gestures/registry'

import { ShapeRenderer } from './renderers/ShapeRenderer'

const drawShapeAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  return gesture?.kind === 'draw' ? gesture.shape : null
})

export function DraftLayer() {
  const draft = useAtomValue(drawShapeAtom)
  if (!draft) return null
  return <ShapeRenderer shape={draft} />
}
