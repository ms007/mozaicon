import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import { selectTool } from '@/features/toolbar/tools/select'
import { to } from '@/features/toolbar/tools/types'
import type { TranslationDraft } from '@/store/atoms/gestures/activeGesture'
import { pointer } from '@/test/toolEvents'

import { activateTool } from './activate'

type Store = ReturnType<typeof createStore>

// Puts the Select tool into its moving state, whose derive is the move draft.
// `null` returns it to idle.
export function seedMove(store: Store, draft: TranslationDraft | null): void {
  activateTool(store, selectTool.id)
  if (draft === null) {
    applyTransition(store, selectTool, to(selectTool.initial), { oneShot: false })
    return
  }
  applyTransition(
    store,
    selectTool,
    to({
      s: 'moving',
      origin: pointer([0, 0]),
      current: pointer([draft.dx, draft.dy]),
      ids: draft.ids,
      pending: draft.selection ?? null,
      snapReference: null,
      snap: false,
      invertSnap: false,
    }),
    { oneShot: false },
  )
}
