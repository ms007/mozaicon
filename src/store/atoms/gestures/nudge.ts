import { atom } from 'jotai'

import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import { nudgeDraftOf } from '@/features/toolbar/tools/nudgeFragment'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'

import { type TranslationDraft, translationGestureOver } from './createTranslationGesture'

// The tools → their commands → createCommand → the registry → this module is an
// import cycle, so the tools must only be touched inside the read function. Only
// the active tool can be nudging: switchTool cancels a busy tool first.
const nudge = translationGestureOver(
  'nudge',
  atom<TranslationDraft | null>(
    (get) =>
      nudgeDraftOf(get(toolStateAtom(selectTool))) ?? nudgeDraftOf(get(toolStateAtom(rectTool))),
  ),
)

export const nudgeDraftAtom = nudge.draftAtom
export const nudgeDraftForShapeAtom = nudge.draftForShapeAtom
export const nudgeAdapter = nudge.adapter
