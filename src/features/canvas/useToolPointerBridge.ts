import { useSetAtom, useStore } from 'jotai'
import { useCallback, useRef } from 'react'

import { isCanvasTarget } from '@/features/canvas/input/hitTest'
import { DRAG_THRESHOLD_PX, screenDistance } from '@/lib/geometry/distance'
import type { FrameScheduler, GestureSampler } from '@/lib/svg/gestureSampler'
import { createGestureSampler, rafScheduler } from '@/lib/svg/gestureSampler'
import { screenToViewBox } from '@/lib/svg/screenToViewBox'
import { cancelDraftAtom } from '@/store/atoms/draft'
import {
  type MarqueeDraft,
  marqueeDraftAtom,
  previewSelectedIdsAtom,
} from '@/store/atoms/marquee-draft'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { clearSelectionCommand, selectShapesCommand } from '@/store/commands/selectionCommands'

export type PointerHandlers<E extends Element = Element> = {
  onPointerDown: (e: React.PointerEvent<E>) => void
  onPointerMove: (e: React.PointerEvent<E>) => void
  onPointerUp: (e: React.PointerEvent<E>) => void
  onPointerCancel: (e: React.PointerEvent<E>) => void
}

// The marquee of the Select tool until it moves into the dispatcher. Draw
// tools run through the dispatcher (input/dispatcher.ts).
export function useToolPointerBridge(
  marqueeEnabled: boolean,
  svgRef: React.RefObject<SVGSVGElement | null>,
  scheduler: FrameScheduler = rafScheduler,
): PointerHandlers {
  const store = useStore()
  const cancelDraft = useSetAtom(cancelDraftAtom)
  const samplerRef = useRef<GestureSampler | null>(null)

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!marqueeEnabled || e.button !== 0) return
      const svg = svgRef.current
      if (!svg || !isCanvasTarget(e.target, e.currentTarget, svg)) return

      samplerRef.current?.stop()
      const sampler = createGestureSampler(svg, scheduler)
      samplerRef.current = sampler

      const vb = sampler.toViewBox({ x: e.clientX, y: e.clientY })
      const draft: MarqueeDraft = {
        pointerId: e.pointerId,
        startScreen: { x: e.clientX, y: e.clientY },
        startViewBox: vb,
        current: vb,
        additive: e.shiftKey,
        baseSelection: e.shiftKey ? store.get(selectedIdsAtom) : [],
      }
      store.set(marqueeDraftAtom, draft)
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    [marqueeEnabled, store, svgRef, scheduler],
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const sampler = samplerRef.current
      if (!marqueeEnabled) return
      const draft = store.get(marqueeDraftAtom)
      if (!draft || !sampler) return
      sampler.schedule(
        { x: e.clientX, y: e.clientY },
        { shift: e.shiftKey, alt: e.altKey },
        (sample) => {
          const currentDraft = store.get(marqueeDraftAtom)
          if (!currentDraft) return
          if (
            sample.point.x === currentDraft.current.x &&
            sample.point.y === currentDraft.current.y
          )
            return
          store.set(marqueeDraftAtom, { ...currentDraft, current: sample.point })
        },
      )
    },
    [marqueeEnabled, store],
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      const svg = svgRef.current
      const target = e.currentTarget
      const sampler = samplerRef.current
      try {
        if (!svg) return
        if (sampler) sampler.stop()
        if (!marqueeEnabled) return

        const draft = store.get(marqueeDraftAtom)
        if (!draft) return
        const dist = screenDistance(draft.startScreen, { x: e.clientX, y: e.clientY })
        if (dist < DRAG_THRESHOLD_PX) {
          store.set(marqueeDraftAtom, null)
          if (!draft.additive) {
            store.set(clearSelectionCommand, undefined)
          }
        } else {
          const releasePoint = sampler
            ? sampler.toViewBox({ x: e.clientX, y: e.clientY })
            : screenToViewBox(svg, e.clientX, e.clientY)
          store.set(marqueeDraftAtom, { ...draft, current: releasePoint })
          const ids = store.get(previewSelectedIdsAtom)
          store.set(marqueeDraftAtom, null)
          store.set(selectShapesCommand, ids)
        }
      } finally {
        samplerRef.current = null
        if (target.hasPointerCapture(e.pointerId)) {
          target.releasePointerCapture(e.pointerId)
        }
      }
    },
    [marqueeEnabled, store, svgRef],
  )

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent) => {
      const sampler = samplerRef.current
      if (sampler) {
        sampler.stop()
        samplerRef.current = null
      }
      cancelDraft()
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    },
    [cancelDraft],
  )

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
  }
}
