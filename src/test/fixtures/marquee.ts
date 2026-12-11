import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import type { MarqueeDraft } from '@/features/toolbar/tools/marqueeFragment'
import { selectTool } from '@/features/toolbar/tools/select'
import { to } from '@/features/toolbar/tools/types'
import { NO_MODS } from '@/test/toolEvents'

type Store = ReturnType<typeof createStore>

const baseDraft: MarqueeDraft = {
  pointerId: 1,
  startScreen: { x: 0, y: 0 },
  startViewBox: { x: 0, y: 0 },
  current: { x: 0, y: 0 },
  additive: false,
  baseSelection: [],
}

export function makeMarqueeDraft(overrides: Partial<MarqueeDraft> = {}): MarqueeDraft {
  return { ...baseDraft, ...overrides }
}

// Puts the Select tool into its marquee state, whose derive is the marquee draft.
// `null` returns it to idle.
export function seedMarquee(store: Store, draft: MarqueeDraft | null): void {
  if (draft === null) {
    applyTransition(store, selectTool, to(selectTool.initial), { oneShot: false })
    return
  }
  const mods = { ...NO_MODS, shift: draft.additive }
  applyTransition(
    store,
    selectTool,
    to({
      s: 'marquee',
      origin: {
        point: draft.startViewBox,
        screen: draft.startScreen,
        mods,
        pointerId: draft.pointerId,
      },
      current: {
        point: draft.current,
        screen: draft.startScreen,
        mods,
        pointerId: draft.pointerId,
      },
      additive: draft.additive,
      base: draft.baseSelection,
    }),
    { oneShot: false },
  )
}
