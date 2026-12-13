// PROTOTYPE, throwaway. Question: which line widths and opacities suit the
// Design Grid and the Pixel Grid? Answer: variant A, with solid Pixel Grid lines. Three presets on the real canvas,
// switchable via ?variant=, each tunable live.
import { atom } from 'jotai'

import { canvasSizeAtom } from '@/store/atoms/canvas'

export interface Line {
  width: number
  opacity: number
}

export interface Config {
  fine: Line
  major: Line
  axes: Line
  boundary: Line
  spacing: Line
  keylines: Line
  cross: Line
  crossSize: number
  solid: Line
  pixelGridStyle: 'crosses' | 'solid'
  paddingOpacity: number
  canvasSize: number
  halfPixelOffset: boolean
}

export type VariantKey = 'A' | 'B' | 'C'

export const VARIANTS: Record<VariantKey, { name: string; config: Config }> = {
  A: {
    name: 'Agreed: 1px, keylines 1.5px',
    config: {
      fine: { width: 1, opacity: 0.25 },
      major: { width: 1, opacity: 0.5 },
      axes: { width: 1, opacity: 0.5 },
      boundary: { width: 1.5, opacity: 1 },
      spacing: { width: 1, opacity: 1 },
      keylines: { width: 1.5, opacity: 1 },
      cross: { width: 1, opacity: 0.35 },
      crossSize: 7,
      solid: { width: 1, opacity: 0.12 },
      pixelGridStyle: 'solid',
      paddingOpacity: 0.35,
      canvasSize: 528,
      halfPixelOffset: true,
    },
  },
  B: {
    name: 'Template as drawn, 512px canvas',
    config: {
      fine: { width: 0.43, opacity: 0.3 },
      major: { width: 0.85, opacity: 0.42 },
      axes: { width: 0.85, opacity: 0.35 },
      boundary: { width: 0.85, opacity: 1 },
      spacing: { width: 1.28, opacity: 1 },
      keylines: { width: 1.7, opacity: 1 },
      cross: { width: 0.85, opacity: 0.5 },
      crossSize: 3,
      solid: { width: 1, opacity: 0.12 },
      pixelGridStyle: 'solid',
      paddingOpacity: 0.35,
      canvasSize: 512,
      halfPixelOffset: false,
    },
  },
  C: {
    name: 'Bolder grid, quiet keylines',
    config: {
      fine: { width: 1, opacity: 0.2 },
      major: { width: 1, opacity: 0.4 },
      axes: { width: 1, opacity: 0.3 },
      boundary: { width: 1, opacity: 0.7 },
      spacing: { width: 1, opacity: 0.6 },
      keylines: { width: 1, opacity: 0.6 },
      cross: { width: 1, opacity: 0.5 },
      crossSize: 3,
      solid: { width: 1, opacity: 0.12 },
      pixelGridStyle: 'solid',
      paddingOpacity: 0.2,
      canvasSize: 528,
      halfPixelOffset: true,
    },
  },
}

const param = new URLSearchParams(window.location.search).get('variant')
const initial: VariantKey = param === 'B' || param === 'C' ? param : 'A'

export const variantAtom = atom<VariantKey>(initial)
export const designGridOnAtom = atom(false)

const overridesAtom = atom<Config>(VARIANTS[initial].config)
export const configAtom = atom(
  (get) => get(overridesAtom),
  (_get, set, config: Config) => {
    set(overridesAtom, config)
    set(canvasSizeAtom, config.canvasSize)
  },
)
