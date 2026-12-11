import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { onTestFinished, vi } from 'vitest'

import { Artboard } from '@/features/canvas/Artboard'
import type { ShortcutBinding } from '@/features/shortcuts/registry'

import { renderWithStore, type RenderWithStoreResult, type TestStore } from './renderWithStore'
import { ShortcutListener } from './ShortcutListener'

export const CTM_SCALE = 2

export function firePointer(
  el: Element,
  type: string,
  overrides: Record<string, unknown> = {},
): PointerEvent {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    button: 0,
    buttons: 1,
    clientX: 100,
    clientY: 100,
    ...overrides,
  })
  el.dispatchEvent(event)
  return event
}

export function mockCapture(el: Element) {
  const setCapture = vi.fn()
  const releaseCapture = vi.fn()
  const hasCapture = vi.fn().mockReturnValue(true)
  el.setPointerCapture = setCapture
  el.releasePointerCapture = releaseCapture
  el.hasPointerCapture = hasCapture
  return { setCapture, releaseCapture, hasCapture }
}

// Screen = viewBox * scale. A power of two keeps the conversion exact in tests.
export function mockScreenCTM(svg: SVGSVGElement, scale = CTM_SCALE) {
  const matrix = {
    a: scale,
    b: 0,
    c: 0,
    d: scale,
    e: 0,
    f: 0,
    inverse: () => ({ a: 1 / scale, b: 0, c: 0, d: 1 / scale, e: 0, f: 0 }),
  }
  const getScreenCTM = vi.fn().mockReturnValue(matrix)
  svg.getScreenCTM = getScreenCTM
  return getScreenCTM
}

export type AnimationFrames = {
  flush(): void
  pending(): number
}

export function mockAnimationFrames(): AnimationFrames {
  const queue = new Map<number, FrameRequestCallback>()
  let nextId = 1
  const request = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
    const id = nextId++
    queue.set(id, cb)
    return id
  })
  const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
    queue.delete(id)
  })
  onTestFinished(() => {
    request.mockRestore()
    cancel.mockRestore()
  })
  return {
    flush() {
      const callbacks = [...queue.values()]
      queue.clear()
      act(() => {
        for (const cb of callbacks) cb(performance.now())
      })
    },
    pending: () => queue.size,
  }
}

export function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'visibilityState')
  })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

export function pressKey(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
    window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, ...init }))
  })
}

export type ArtboardHarness = RenderWithStoreResult & {
  artboard: HTMLDivElement
  svg: SVGSVGElement
  capture: ReturnType<typeof mockCapture>
  frames: AnimationFrames
  shapeElements(): Element[]
  fire(
    target: Element,
    type: string,
    at: [number, number],
    init?: Record<string, unknown>,
  ): PointerEvent
  down(at: [number, number], init?: Record<string, unknown>): PointerEvent
  move(at: [number, number], init?: Record<string, unknown>): PointerEvent
  up(at: [number, number], init?: Record<string, unknown>): PointerEvent
  cancel(init?: Record<string, unknown>): PointerEvent
}

export type ArtboardOptions = {
  // Extra shortcut bindings next to the canvas and toolbar ones.
  bindings?: ShortcutBinding[]
  // Mount the shortcut listener around the Artboard, as App does, instead of
  // before it. That flips which window keydown listener registers first.
  shortcutsAround?: boolean
}

// Renders the Artboard with the canvas and toolbar shortcuts, a mocked CTM,
// pointer capture and a manual animation-frame queue. Points are client px.
export function renderArtboard(
  seed?: (store: TestStore) => void,
  beside?: ReactNode,
  { bindings, shortcutsAround = false }: ArtboardOptions = {},
): ArtboardHarness {
  const frames = mockAnimationFrames()
  const utils = renderWithStore(
    shortcutsAround ? (
      <>
        <ShortcutListener extra={bindings}>
          <Artboard />
        </ShortcutListener>
        {beside}
      </>
    ) : (
      <>
        <ShortcutListener extra={bindings} />
        <Artboard />
        {beside}
      </>
    ),
    seed,
  )
  const svg = utils.container.querySelector<SVGSVGElement>('svg[aria-label="Icon canvas"]')
  const artboard = svg?.parentElement
  if (!svg || !(artboard instanceof HTMLDivElement)) throw new Error('Artboard not rendered')
  mockScreenCTM(svg)
  const capture = mockCapture(artboard)

  const at = (target: Element, type: string, [x, y]: [number, number], init = {}) => {
    let event: PointerEvent | undefined
    act(() => {
      event = firePointer(target, type, { clientX: x, clientY: y, ...init })
    })
    if (!event) throw new Error('pointer event not dispatched')
    return event
  }

  return {
    ...utils,
    artboard,
    svg,
    capture,
    frames,
    shapeElements: () => [...svg.querySelectorAll(':scope > g > rect:not([data-testid])')],
    fire: at,
    down: (point, init) => at(artboard, 'pointerdown', point, init),
    move: (point, init) => at(artboard, 'pointermove', point, init),
    up: (point, init) => at(artboard, 'pointerup', point, { buttons: 0, ...init }),
    cancel: (init) => at(artboard, 'pointercancel', [0, 0], { buttons: 0, ...init }),
  }
}
