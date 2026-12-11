import { useAtomValue } from 'jotai'

import { drawToolDraftAtom } from '@/store/atoms/gestures/drawTool'

import { ShapeRenderer } from './renderers/ShapeRenderer'

export function DraftLayer() {
  const draft = useAtomValue(drawToolDraftAtom)
  if (!draft) return null
  return <ShapeRenderer shape={draft} />
}
