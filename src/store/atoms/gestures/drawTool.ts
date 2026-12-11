import { atom } from 'jotai'

import { rectTool } from '@/features/toolbar/tools/rect'
import type { Shape } from '@/types/shapes'

import { drawDisplayBbox } from './draw'
import type { GestureAdapter } from './registry'

// rect → createDragTool → addShape → createCommand → this registry is an
// import cycle, so `rectTool` must only be touched inside the read function.
export const drawToolDraftAtom = atom<Shape | null>((get) => get(rectTool.draftAtom))

export const drawToolAdapter: GestureAdapter<Shape> = {
  name: 'drawTool',
  draftAtom: drawToolDraftAtom,
  displayBbox: drawDisplayBbox,
}
