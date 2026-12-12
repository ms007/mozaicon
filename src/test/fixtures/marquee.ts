import type { createStore } from 'jotai'

import { applyTransition } from '@/features/canvas/input/applyTransition'
import { selectTool } from '@/features/toolbar/tools/select'
import { to } from '@/features/toolbar/tools/types'
import type { Vec2 } from '@/lib/geometry/vec2'
import { NO_MODS } from '@/test/toolEvents'

import { activateTool } from './activate'

type Store = ReturnType<typeof createStore>

// The marquee state a seed puts the Select tool in, in viewBox and screen points.
export type MarqueeDraft = {
  pointerId: number
  startScreen: Vec2
  startViewBox: Vec2
  current: Vec2
  additive: boolean
  baseSelection: readonly string[]
}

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
  activateTool(store, selectTool.id)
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
