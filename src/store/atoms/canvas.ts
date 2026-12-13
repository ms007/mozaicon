import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { activeIconAtom } from './project'

export const CANVAS_SIZE = 528

// One unit of a 24×24 icon, so the padding ring is as wide as one grid cell.
export const ARTBOARD_PADDING = CANVAS_SIZE / 24

// Single source for the canvas coordinate system. Immer keeps the viewBox array
// referentially stable across unrelated document mutations, so the default
// Object.is equality already suppresses spurious re-renders.
export const viewBoxAtom = selectAtom(activeIconAtom, (doc) => doc.viewBox)

export const viewBoxScaleAtom = atom((get) => {
  const viewBoxWidth = get(viewBoxAtom)[2]
  return CANVAS_SIZE / viewBoxWidth
})
