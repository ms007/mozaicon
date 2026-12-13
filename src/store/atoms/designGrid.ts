import { atom } from 'jotai'

import { viewBoxAtom } from './canvas'

export const showDesignGridAtom = atom(false)

// The Design Grid is a template for a 24×24 icon; any other viewBox keeps the Pixel Grid.
export const designGridShownAtom = atom((get) => {
  if (!get(showDesignGridAtom)) return false
  const [minX, minY, width, height] = get(viewBoxAtom)
  return minX === 0 && minY === 0 && width === 24 && height === 24
})
