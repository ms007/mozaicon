import { atom } from 'jotai'

import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import { moveDraftOf } from '@/features/toolbar/tools/clickMoveFragment'
import { selectTool } from '@/features/toolbar/tools/select'

import { type TranslationDraft, translationGestureOver } from './createTranslationGesture'

// select → clickMoveFragment → moveSelection → createCommand → the registry → this
// module is an import cycle, so `selectTool` must only be touched inside the read function.
const move = translationGestureOver(
  'move',
  atom<TranslationDraft | null>((get) => moveDraftOf(get(toolStateAtom(selectTool)))),
)

export const moveDraftAtom = move.draftAtom
export const isMovingAtom = move.isActiveAtom
isMovingAtom.debugLabel = 'isMovingAtom'
export const moveDraftForShapeAtom = move.draftForShapeAtom
export const moveAdapter = move.adapter
