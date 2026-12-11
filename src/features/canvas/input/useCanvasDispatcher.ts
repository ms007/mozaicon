import { useStore } from 'jotai'
import { useEffect } from 'react'

import { type FrameScheduler, rafScheduler } from '@/lib/svg/gestureSampler'

import { attachCanvasDispatcher } from './dispatcher'

export function useCanvasDispatcher(
  artboardRef: React.RefObject<HTMLElement | null>,
  svgRef: React.RefObject<SVGSVGElement | null>,
  scheduler: FrameScheduler = rafScheduler,
): void {
  const store = useStore()

  useEffect(() => {
    const artboard = artboardRef.current
    const svg = svgRef.current
    if (!artboard || !svg) return
    return attachCanvasDispatcher({ store, artboard, svg, scheduler })
  }, [store, artboardRef, svgRef, scheduler])
}
