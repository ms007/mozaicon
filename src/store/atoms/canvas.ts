import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { activeIconAtom } from './project'

export const CANVAS_SIZE = 528

// PROTOTYPE: see src/features/canvas/prototype/designGridProto.ts
export const canvasSizeAtom = atom(
  new URLSearchParams(window.location.search).get('variant') === 'B' ? 512 : CANVAS_SIZE,
)

// Single source for the canvas coordinate system. Immer keeps the viewBox array
// referentially stable across unrelated document mutations, so the default
// Object.is equality already suppresses spurious re-renders.
export const viewBoxAtom = selectAtom(activeIconAtom, (doc) => doc.viewBox)

export const viewBoxScaleAtom = atom((get) => {
  const viewBoxWidth = get(viewBoxAtom)[2]
  return get(canvasSizeAtom) / viewBoxWidth
})
