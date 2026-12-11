import { useAtomValue } from 'jotai'

import { draftShapeAtom } from '@/store/atoms/draft'
import { drawToolDraftAtom } from '@/store/atoms/gestures/drawTool'

import { ShapeRenderer } from './renderers/ShapeRenderer'

export function DraftLayer() {
  const toolDraft = useAtomValue(drawToolDraftAtom)
  const writtenDraft = useAtomValue(draftShapeAtom)
  const draft = toolDraft ?? writtenDraft
  if (!draft) return null
  return <ShapeRenderer shape={draft} />
}
