import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { cancelGesturesAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { resizeDraftAtom } from '@/store/atoms/resize-draft'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'
import { renderHookWithStore } from '@/test/renderWithStore'
import { seedSelection } from '@/test/seedSelection'

import { useResizeGesture } from './useResizeGesture'

const rect = makeRect({ id: 's1', x: 0, y: 0, width: 100, height: 50 })
const testDoc = makeIcon([rect])

function makeSvgRef(ctm: DOMMatrix | null = new DOMMatrix([1, 0, 0, 1, 0, 0])) {
  const svg = { getScreenCTM: () => ctm } as unknown as SVGSVGElement
  return { current: svg }
}

function pointerDown(overrides: Partial<React.PointerEvent> = {}) {
  const setPointerCapture = vi.fn()
  return {
    button: 0,
    pointerId: 1,
    clientX: 100,
    clientY: 50,
    shiftKey: false,
    altKey: false,
    stopPropagation: vi.fn(),
    preventDefault: vi.fn(),
    currentTarget: { setPointerCapture },
    ...overrides,
  } as unknown as React.PointerEvent
}

function windowPointerEvent(type: string, overrides: Partial<PointerEvent> = {}) {
  return new PointerEvent(type, {
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    ...overrides,
  })
}

function setup(ctm?: DOMMatrix | null) {
  const svgRef = makeSvgRef(ctm)
  const bbox = { x: 0, y: 0, width: 100, height: 50 }

  const { result, store } = renderHookWithStore(
    () => useResizeGesture(svgRef),
    (s) => {
      s.set(activeIconAtom, testDoc)
      seedSelection(s, ['s1'])
    },
  )

  function startDrag(e?: Partial<React.PointerEvent>) {
    act(() => {
      result.current.onHandlePointerDown('se', bbox, pointerDown(e))
    })
  }

  return { result, store, startDrag, svgRef }
}

describe('useResizeGesture (sampler integration)', () => {
  it('creates sampler at gesture start — CTM read once', () => {
    const ctm = new DOMMatrix([2, 0, 0, 2, 10, 20])
    const { svgRef, startDrag } = setup(ctm)
    const svg = svgRef.current
    const spy = vi.spyOn(svg, 'getScreenCTM')

    startDrag()
    spy.mockClear()

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 130, clientY: 70 }))
    })

    expect(spy).not.toHaveBeenCalled()
  })

  it('frame-throttles resizeDraftAtom writes (≤1 per frame)', () => {
    vi.useFakeTimers()
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(vi.fn())

    const { startDrag, store } = setup()
    startDrag()

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 110, clientY: 55 }))
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 120, clientY: 60 }))
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 130, clientY: 70 }))
    })

    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(rafCallbacks).toHaveLength(1)

    act(() => {
      rafCallbacks[0](performance.now())
    })

    const draft = store.get(resizeDraftAtom)
    expect(draft).not.toBeNull()
    expect(draft?.s1).toEqual({ x: 0, y: 0, width: 130, height: 70 })

    vi.useRealTimers()
  })

  it('pointerup uses synchronous sampler.toViewBox and commits', () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(() => 1)
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(vi.fn())

    const { startDrag, store } = setup()
    startDrag()

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointerup', { clientX: 150, clientY: 75 }))
    })

    expect(store.get(resizeDraftAtom)).toBeNull()

    const shapes = store.get(activeIconAtom).shapes
    const updated = shapes.find((s) => s.id === 's1')
    expect(updated).toMatchObject({ x: 0, y: 0, width: 150, height: 75 })

    vi.useRealTimers()
  })

  it('sampler is discarded at pointerup — no frame fires after release', () => {
    vi.useFakeTimers()
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(vi.fn())

    const { startDrag, store } = setup()
    startDrag()

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 120, clientY: 60 }))
    })

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointerup', { clientX: 150, clientY: 75 }))
    })

    // The pending move frame should have been cancelled by stop()
    if (rafCallbacks.length > 0) {
      act(() => {
        rafCallbacks[0](performance.now())
      })
    }

    // Draft must be null (not the stale move value)
    expect(store.get(resizeDraftAtom)).toBeNull()

    vi.useRealTimers()
  })

  it('retains window-pointer-listener model — window pointermove drives resize', () => {
    vi.useFakeTimers()
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(vi.fn())

    const { startDrag, store } = setup()
    startDrag()

    // Dispatch on window (not on the svg element) — proves window-listener model
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 120, clientY: 60 }))
    })

    act(() => {
      rafCallbacks[0](performance.now())
    })

    expect(store.get(resizeDraftAtom)).not.toBeNull()

    vi.useRealTimers()
  })
})

describe('useResizeGesture (cancellation)', () => {
  function withFrames() {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(vi.fn())
    return () => {
      const pending = rafCallbacks.splice(0)
      act(() => {
        for (const cb of pending) cb(performance.now())
      })
    }
  }

  function moveTo(flush: () => void, clientX: number, clientY: number) {
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX, clientY }))
    })
    flush()
  }

  function rectS1(store: ReturnType<typeof setup>['store']) {
    return store.get(activeIconAtom).shapes.find((s) => s.id === 's1')
  }

  it('cancelGesturesAtom after a move, then pointerup, leaves the geometry and history unchanged', () => {
    const flush = withFrames()
    const { startDrag, store } = setup()
    const undoBefore = countUndoSteps(store)

    startDrag()
    moveTo(flush, 150, 80)
    expect(store.get(resizeDraftAtom)).not.toBeNull()

    act(() => {
      store.set(cancelGesturesAtom)
    })
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointerup', { clientX: 150, clientY: 80 }))
    })

    expect(rectS1(store)).toMatchObject({ x: 0, y: 0, width: 100, height: 50 })
    expect(countUndoSteps(store)).toBe(undoBefore)
  })

  it('a frame still pending at cancelGesturesAtom does not bring the draft back', () => {
    const flush = withFrames()
    const { startDrag, store } = setup()
    const undoBefore = countUndoSteps(store)

    startDrag()
    moveTo(flush, 150, 80)
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointermove', { clientX: 160, clientY: 85 }))
    })
    act(() => {
      store.set(cancelGesturesAtom)
    })
    flush()

    expect(store.get(resizeDraftAtom)).toBeNull()

    act(() => {
      window.dispatchEvent(windowPointerEvent('pointerup', { clientX: 160, clientY: 85 }))
    })

    expect(rectS1(store)).toMatchObject({ x: 0, y: 0, width: 100, height: 50 })
    expect(countUndoSteps(store)).toBe(undoBefore)
  })

  it('cancelGesturesAtom ends the resize: later moves write no draft', () => {
    const flush = withFrames()
    const { startDrag, store } = setup()

    startDrag()
    moveTo(flush, 150, 80)
    act(() => {
      store.set(cancelGesturesAtom)
    })
    moveTo(flush, 170, 90)

    expect(store.get(resizeDraftAtom)).toBeNull()
  })

  it('pointercancel clears the draft and commits nothing', () => {
    const flush = withFrames()
    const { startDrag, store } = setup()
    const undoBefore = countUndoSteps(store)

    startDrag()
    moveTo(flush, 150, 80)
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointercancel', { clientX: 150, clientY: 80 }))
    })

    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(rectS1(store)).toMatchObject({ x: 0, y: 0, width: 100, height: 50 })
    expect(countUndoSteps(store)).toBe(undoBefore)

    moveTo(flush, 170, 90)
    act(() => {
      window.dispatchEvent(windowPointerEvent('pointerup', { clientX: 170, clientY: 90 }))
    })

    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(rectS1(store)).toMatchObject({ width: 100, height: 50 })
    expect(countUndoSteps(store)).toBe(undoBefore)
  })
})
