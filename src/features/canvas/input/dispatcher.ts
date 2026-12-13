import type { ToolDescriptor } from '@/features/toolbar/registry'
import { screenDistance } from '@/lib/geometry/distance'
import {
  createGestureSampler,
  type FrameScheduler,
  type GestureSampler,
} from '@/lib/svg/gestureSampler'
import type { JotaiStore } from '@/store/types'

import {
  activeToolAtom,
  activeToolDescriptor,
  cancelActiveTool,
  isDescriptorBusy,
  sendToTool,
} from './activeTool'
import { toolStateAtom } from './applyTransition'
import type { CanvasEvent, Hit, PointerInfo } from './events'
import { clearHeldKeys, heldKeysAtom } from './heldKeys'
import { hitTest, isCanvasTarget } from './hitTest'

export type CanvasDispatcherOptions = {
  store: JotaiStore
  artboard: HTMLElement
  svg: SVGSVGElement
  scheduler: FrameScheduler
}

type Press = {
  descriptor: ToolDescriptor
  pointerId: number
  origin: PointerInfo
  hit: Hit
  threshold: number
  started: boolean
  sampler: GestureSampler
}

function pointerInfoOf(e: PointerEvent, sampler: GestureSampler): PointerInfo {
  const screen = { x: e.clientX, y: e.clientY }
  return {
    point: sampler.toViewBox(screen),
    screen,
    mods: { shift: e.shiftKey, alt: e.altKey, meta: e.metaKey, ctrl: e.ctrlKey },
    pointerId: e.pointerId,
  }
}

// The Canvas Input Dispatcher (docs/tools.md): the one entry for pointer input
// on the canvas. Returns the function that detaches its listeners.
export function attachCanvasDispatcher({
  store,
  artboard,
  svg,
  scheduler,
}: CanvasDispatcherOptions): () => void {
  let press: Press | null = null
  let hoverSampler: GestureSampler | null = null

  const stopHover = () => {
    hoverSampler?.stop()
    hoverSampler = null
  }

  const sendHover = (ev: CanvasEvent) => {
    const descriptor = activeToolDescriptor(store.get)
    if (descriptor) sendToTool(store, descriptor, ev)
  }

  const onHoverMove = (e: PointerEvent) => {
    if (!isCanvasTarget(e.target, artboard, svg)) {
      stopHover()
      sendHover({ type: 'leave' })
      return
    }
    const target = e.target
    hoverSampler ??= createGestureSampler(svg, scheduler)
    const sampler = hoverSampler
    sampler.schedule({ x: e.clientX, y: e.clientY }, { shift: e.shiftKey, alt: e.altKey }, () => {
      if (press) return
      sendHover({ type: 'hover', hit: hitTest(target), ...pointerInfoOf(e, sampler) })
    })
  }

  // pointerleave of every descendant passes the capture phase; only the Artboard's own counts.
  const onPointerLeave = (e: PointerEvent) => {
    if (e.target !== artboard || press) return
    stopHover()
    sendHover({ type: 'leave' })
  }

  // Cleared before the release, so the lostpointercapture it fires is ignored.
  const endPress = () => {
    const p = press
    if (!p) return
    press = null
    p.sampler.stop()
    if (artboard.hasPointerCapture(p.pointerId)) artboard.releasePointerCapture(p.pointerId)
  }

  // sendToTool has reset the tool to `initial`; the rest of the pointer is dropped.
  const send = (p: Press, ev: CanvasEvent) => {
    try {
      sendToTool(store, p.descriptor, ev)
    } catch (error) {
      if (press === p) endPress()
      throw error
    }
  }

  // A cancel from outside (Escape, switchTool) leaves the tool idle or
  // switches it; the rest of that pointer's events are dropped.
  const livePress = (pointerId: number): Press | null => {
    const p = press
    if (p?.pointerId !== pointerId) return null
    const alive =
      store.get(activeToolAtom) === p.descriptor.id && isDescriptorBusy(store.get, p.descriptor)
    if (!alive) {
      endPress()
      return null
    }
    return p
  }

  const startDrag = (p: Press, info: PointerInfo) => {
    p.started = true
    send(p, { type: 'drag-start', origin: p.origin, hit: p.hit, ...info })
  }

  const onPointerDown = (e: PointerEvent) => {
    if (!isCanvasTarget(e.target, artboard, svg)) return
    if (press && livePress(press.pointerId)) return
    if (e.button !== 0) return
    const descriptor = activeToolDescriptor(store.get)
    if (!descriptor) return
    if (isDescriptorBusy(store.get, descriptor)) return
    stopHover()
    const hit = hitTest(e.target)

    const sampler = createGestureSampler(svg, scheduler)
    const origin = pointerInfoOf(e, sampler)
    artboard.setPointerCapture(e.pointerId)
    const p: Press = {
      descriptor,
      pointerId: e.pointerId,
      origin,
      hit,
      threshold: 0,
      started: false,
      sampler,
    }
    press = p
    send(p, { type: 'down', hit, heldKeys: store.get(heldKeysAtom), ...origin })
    if (!livePress(e.pointerId)) return
    p.threshold = descriptor.tool.dragThreshold(store.get(toolStateAtom(descriptor.tool)))
  }

  const onPointerMove = (e: PointerEvent) => {
    // A button still held after its press ended (a cancel) is no hover either.
    if (!press) {
      if (e.buttons === 0) onHoverMove(e)
      return
    }
    const p = livePress(e.pointerId)
    if (!p) return
    const screen = { x: e.clientX, y: e.clientY }
    p.sampler.schedule(screen, { shift: e.shiftKey, alt: e.altKey }, () => {
      if (livePress(p.pointerId) !== p) return
      const info = pointerInfoOf(e, p.sampler)
      if (p.started) {
        send(p, { type: 'drag', ...info })
      } else if (screenDistance(p.origin.screen, info.screen) >= p.threshold) {
        startDrag(p, info)
      }
    })
  }

  const onPointerUp = (e: PointerEvent) => {
    const p = livePress(e.pointerId)
    if (!p) return
    p.sampler.stop()
    const info = pointerInfoOf(e, p.sampler)
    if (!p.started && screenDistance(p.origin.screen, info.screen) >= p.threshold) {
      startDrag(p, info)
    }
    if (livePress(p.pointerId) === p) send(p, { type: 'up', wasDrag: p.started, ...info })
    endPress()
  }

  const onPointerCancel = (e: PointerEvent) => {
    const p = livePress(e.pointerId)
    if (!p) return
    send(p, { type: 'cancel', reason: 'pointercancel' })
    endPress()
  }

  const onLostPointerCapture = (e: PointerEvent) => {
    const p = livePress(e.pointerId)
    if (!p) return
    try {
      send(p, { type: 'cancel', reason: 'pointercancel' })
    } finally {
      endPress()
    }
  }

  const onBlur = () => {
    clearHeldKeys(store)
    try {
      cancelActiveTool(store, 'blur')
    } finally {
      endPress()
    }
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') onBlur()
  }

  const onContextMenu = (e: MouseEvent) => {
    const descriptor = activeToolDescriptor(store.get)
    if (descriptor && isDescriptorBusy(store.get, descriptor)) e.preventDefault()
  }

  const listeners = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerUp],
    ['pointercancel', onPointerCancel],
    ['lostpointercapture', onLostPointerCapture],
    ['pointerleave', onPointerLeave],
  ] as const
  for (const [type, listener] of listeners) {
    artboard.addEventListener(type, listener, { capture: true })
  }
  artboard.addEventListener('contextmenu', onContextMenu)
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    endPress()
    stopHover()
    for (const [type, listener] of listeners) {
      artboard.removeEventListener(type, listener, { capture: true })
    }
    artboard.removeEventListener('contextmenu', onContextMenu)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
