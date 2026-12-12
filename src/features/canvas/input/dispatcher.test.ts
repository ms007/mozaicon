import { atom, createStore } from 'jotai'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'
import type { ToolId } from '@/features/toolbar/tools/types'
import { commit } from '@/features/toolbar/tools/types'
import type { FrameScheduler } from '@/lib/svg/gestureSampler'
import { activeGestureAtom } from '@/store/atoms/gestures/registry'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { firePointer, mockCapture, mockScreenCTM, setVisibility } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { drawDraftAtom } from '@/test/gestureViews'
import { keyDown } from '@/test/toolEvents'

import { cancelActiveTool, type KeyEvent, sendKeyToActiveTool } from './activeTool'
import { toolStateAtom } from './applyTransition'
import { attachCanvasDispatcher } from './dispatcher'
import type { CanvasEvent } from './events'

const SVG_NS = 'http://www.w3.org/2000/svg'

function manualScheduler(): FrameScheduler & { flush(): void; pending(): number } {
  const queue = new Map<number, FrameRequestCallback>()
  let nextId = 1
  return {
    request(cb) {
      const id = nextId++
      queue.set(id, cb)
      return id
    },
    cancel(id) {
      queue.delete(id)
    },
    flush() {
      const callbacks = [...queue.values()]
      queue.clear()
      for (const cb of callbacks) cb(0)
    },
    pending: () => queue.size,
  }
}

// Screen = viewBox * 2, like the Artboard harness.
function setup(tool: ToolId = 'rect') {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([makeRect({ id: 's1', x: 0, y: 0, width: 4, height: 4 })]))
  switchTool(store, tool)

  const outer = document.createElement('div')
  const artboard = document.createElement('div')
  const svg = document.createElementNS(SVG_NS, 'svg')
  const shape = document.createElementNS(SVG_NS, 'g')
  shape.setAttribute('data-hit', 'shape')
  shape.setAttribute('data-id', 's1')
  const handle = document.createElementNS(SVG_NS, 'circle')
  handle.setAttribute('data-hit', 'handle')
  handle.setAttribute('data-handle-hit', 'se')
  svg.append(shape, handle)
  const chrome = document.createElement('button')
  artboard.append(svg, chrome)
  outer.appendChild(artboard)
  document.body.appendChild(outer)
  mockScreenCTM(svg)
  const capture = mockCapture(artboard)

  const scheduler = manualScheduler()
  const detach = attachCanvasDispatcher({ store, artboard, svg, scheduler })
  const reduce = vi.spyOn(rectTool, 'reduce')
  const reachedOuter = vi.fn()
  outer.addEventListener('pointerdown', reachedOuter)

  const fire = (
    type: string,
    [x, y]: [number, number],
    init: Record<string, unknown> = {},
    target: Element = artboard,
  ) => firePointer(target, type, { clientX: x, clientY: y, ...init })

  return {
    store,
    artboard,
    svg,
    shape,
    handle,
    chrome,
    capture,
    scheduler,
    reduce,
    reachedOuter,
    events: () => reduce.mock.calls.map(([, ev]) => ev),
    types: () => reduce.mock.calls.map(([, ev]) => ev.type),
    down: (at: [number, number], init?: Record<string, unknown>, target?: Element) =>
      fire('pointerdown', at, init, target),
    move: (at: [number, number], init?: Record<string, unknown>) => fire('pointermove', at, init),
    up: (at: [number, number], init?: Record<string, unknown>) =>
      fire('pointerup', at, { buttons: 0, ...init }),
    cancel: (init?: Record<string, unknown>) => fire('pointercancel', [0, 0], init),
    cleanup: () => {
      detach()
      outer.remove()
    },
  }
}

type Harness = ReturnType<typeof setup>
let current: Harness | null = null
function harness(tool?: ToolId) {
  current = setup(tool)
  return current
}

afterEach(() => {
  current?.cleanup()
  current = null
  vi.restoreAllMocks()
})

function ofType<T extends CanvasEvent['type']>(events: CanvasEvent[], type: T) {
  return events.filter((ev): ev is Extract<CanvasEvent, { type: T }> => ev.type === type)
}

describe('Canvas Input Dispatcher', () => {
  it('G-07: a press on chrome inside the Artboard gets no capture, no event and no stop', () => {
    const h = harness()

    h.down([10, 10], {}, h.chrome)

    expect(h.capture.setCapture).not.toHaveBeenCalled()
    expect(h.reduce).not.toHaveBeenCalled()
    expect(h.reachedOuter).toHaveBeenCalledOnce()
  })

  it('a press on the Artboard sends down with the hit and captures the pointer', () => {
    const h = harness()

    h.down([10, 10], {}, h.shape)

    expect(h.capture.setCapture).toHaveBeenCalledWith(1)
    expect(h.events()).toEqual([
      expect.objectContaining({
        type: 'down',
        hit: { kind: 'shape', id: 's1' },
        point: { x: 5, y: 5 },
        screen: { x: 10, y: 10 },
        pointerId: 1,
      }),
    ])
  })

  it('ignores a non-primary button', () => {
    const h = harness()

    h.down([10, 10], { button: 2, buttons: 2 })

    expect(h.reduce).not.toHaveBeenCalled()
    expect(h.capture.setCapture).not.toHaveBeenCalled()
  })

  it('emits drag-start once the pointer passes the threshold of the state after down', () => {
    const h = harness()
    const threshold = vi
      .spyOn(rectTool, 'dragThreshold')
      .mockImplementation((state) => (state.s === 'pressing' ? 10 : 0))

    h.down([0, 0])
    h.move([6, 6])
    h.scheduler.flush()

    expect(threshold).toHaveBeenCalledWith(expect.objectContaining({ s: 'pressing' }))
    expect(h.types()).toEqual(['down'])

    h.move([6, 8])
    h.scheduler.flush()

    expect(h.types()).toEqual(['down', 'drag-start'])
  })

  it('emits drag-start once, then drag per frame, and up with wasDrag', () => {
    const h = harness()

    h.down([10, 10])
    h.move([20, 20])
    h.scheduler.flush()
    h.move([30, 20])
    h.scheduler.flush()
    h.move([40, 20])
    h.scheduler.flush()
    h.up([40, 30])

    expect(h.types()).toEqual(['down', 'drag-start', 'drag', 'drag', 'up'])
    const [dragStart] = ofType(h.events(), 'drag-start')
    expect(dragStart.origin.screen).toEqual({ x: 10, y: 10 })
    expect(dragStart.point).toEqual({ x: 10, y: 10 })
    expect(ofType(h.events(), 'up')[0]).toMatchObject({ wasDrag: true, point: { x: 20, y: 15 } })
  })

  it('a release below the threshold is an up without a drag', () => {
    const h = harness()

    h.down([10, 10])
    h.move([11, 11])
    h.scheduler.flush()
    h.up([11, 11])

    expect(h.types()).toEqual(['down', 'up'])
    expect(ofType(h.events(), 'up')[0].wasDrag).toBe(false)
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)
  })

  it('a release past the threshold before any frame still starts the drag at the release point', () => {
    const h = harness()

    h.down([10, 10])
    h.move([30, 30])
    h.up([40, 40])

    expect(h.scheduler.pending()).toBe(0)
    expect(h.types()).toEqual(['down', 'drag-start', 'up'])
    expect(ofType(h.events(), 'up')[0].wasDrag).toBe(true)
  })

  it('throttles drag through the injected scheduler: one per frame, the latest point', () => {
    const h = harness()

    h.down([10, 10])
    h.move([20, 20])
    h.scheduler.flush()
    h.move([30, 30])
    h.move([40, 40], { shiftKey: true })
    h.move([50, 44], { altKey: true })

    expect(h.scheduler.pending()).toBe(1)
    expect(h.types()).toEqual(['down', 'drag-start'])

    h.scheduler.flush()

    const drags = ofType(h.events(), 'drag')
    expect(drags).toHaveLength(1)
    expect(drags[0]).toMatchObject({
      point: { x: 25, y: 22 },
      mods: { shift: false, alt: true },
    })
  })

  it('ignores a second pointerId until the first one ends', () => {
    const h = harness()

    h.down([10, 10])
    h.down([100, 100], { pointerId: 2 })
    h.move([200, 200], { pointerId: 2 })
    h.scheduler.flush()
    h.up([200, 200], { pointerId: 2 })
    h.cancel({ pointerId: 2 })

    expect(h.types()).toEqual(['down'])
    expect(h.capture.setCapture).toHaveBeenCalledTimes(1)

    h.cancel()
    h.down([50, 50], { pointerId: 2 })

    expect(h.types()).toEqual(['down', 'cancel', 'down'])
  })

  it('pointercancel sends cancel and releases the capture', () => {
    const h = harness()

    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    h.cancel()

    expect(h.events().at(-1)).toEqual({ type: 'cancel', reason: 'pointercancel' })
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(drawDraftAtom)).toBeNull()
  })

  it('window blur sends cancel(blur), releases the capture and drops the rest of the pointer', () => {
    const h = harness()

    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    window.dispatchEvent(new Event('blur'))
    h.move([50, 50])
    h.scheduler.flush()
    h.up([50, 50])

    expect(h.types()).toEqual(['down', 'drag-start', 'cancel'])
    expect(h.events().at(-1)).toEqual({ type: 'cancel', reason: 'blur' })
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(drawDraftAtom)).toBeNull()
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('a hidden tab sends cancel(blur) to a busy tool', () => {
    const h = harness()

    h.down([10, 10])
    setVisibility('hidden')
    h.up([10, 10])

    expect(h.types()).toEqual(['down', 'cancel'])
    expect(h.events().at(-1)).toEqual({ type: 'cancel', reason: 'blur' })
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('blur and visibilitychange to visible send nothing to an idle tool', () => {
    const h = harness()

    window.dispatchEvent(new Event('blur'))
    setVisibility('visible')

    expect(h.reduce).not.toHaveBeenCalled()
  })

  it('lostpointercapture while a gesture is live sends cancel(pointercancel)', () => {
    const h = harness()

    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    firePointer(h.artboard, 'lostpointercapture')
    h.up([30, 30])

    expect(h.types()).toEqual(['down', 'drag-start', 'cancel'])
    expect(h.events().at(-1)).toEqual({ type: 'cancel', reason: 'pointercancel' })
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('lostpointercapture after the up or of another pointer sends nothing', () => {
    const h = harness()

    h.down([10, 10])
    firePointer(h.artboard, 'lostpointercapture', { pointerId: 2 })
    h.up([10, 10])
    firePointer(h.artboard, 'lostpointercapture')

    expect(h.types()).toEqual(['down', 'up'])
  })

  it('stops listening to the window and the document once detached', () => {
    const h = harness()
    h.down([10, 10])
    h.cleanup()
    current = null

    window.dispatchEvent(new Event('blur'))
    setVisibility('hidden')

    expect(h.types()).toEqual(['down'])
  })

  it('sends nothing of that pointer after a cancel from elsewhere', () => {
    const h = harness()

    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    h.move([40, 40])
    cancelActiveTool(h.store, 'escape')
    h.scheduler.flush()
    h.move([50, 50])
    h.scheduler.flush()
    h.up([50, 50])

    expect(h.types()).toEqual(['down', 'drag-start', 'cancel'])
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('one-shot: a transition that changes the active icon switches to Select', () => {
    const h = harness()

    h.down([10, 10])
    h.up([10, 10])

    expect(h.store.get(activeIconAtom).shapes).toHaveLength(2)
    expect(h.store.get(activeToolAtom)).toBe('select')
  })

  it('one-shot: a transition that leaves the active icon as it was keeps the tool', () => {
    const h = harness()

    h.down([10, 10])
    h.cancel()

    expect(h.store.get(activeToolAtom)).toBe('rect')
  })

  it('prevents contextmenu only while the tool is busy', () => {
    const h = harness()
    const contextmenu = () => firePointer(h.artboard, 'contextmenu').defaultPrevented

    expect(contextmenu()).toBe(false)
    h.down([10, 10])
    expect(contextmenu()).toBe(true)
    h.up([10, 10])
    expect(contextmenu()).toBe(false)
  })
})

describe('Canvas Input Dispatcher: no routing by propagation (I2)', () => {
  it.each(['rect', 'select'] as const)(
    'a press on a handle, a shape or empty canvas (%s) reaches the tool and still bubbles',
    (tool) => {
      const h = harness(tool)
      const outerMove = vi.fn()
      h.artboard.parentElement?.addEventListener('pointermove', outerMove)

      for (const target of [h.handle, h.shape, h.artboard]) {
        h.down([4, 4], {}, target)
        h.move([5, 5])
        h.up([5, 5])
      }

      expect(h.reachedOuter).toHaveBeenCalledTimes(3)
      expect(outerMove).toHaveBeenCalledTimes(3)
    },
  )

  it('Select takes a press on a handle: pressing-handle, captured on the Artboard', () => {
    const h = harness('select')

    h.down([4, 4], {}, h.handle)

    expect(h.capture.setCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(toolStateAtom(selectTool))).toMatchObject({
      s: 'pressing-handle',
      handle: 'se',
    })
  })

  it('S-31: Select on a handle starts the drag past 5 screen px, not 3', () => {
    const h = harness('select')
    const selectReduce = vi.spyOn(selectTool, 'reduce')
    const types = () => selectReduce.mock.calls.map(([, ev]) => ev.type)

    h.down([8, 8], {}, h.handle)
    h.move([12, 8])
    h.scheduler.flush()

    expect(types()).toEqual(['down'])

    h.move([13, 8])
    h.scheduler.flush()

    expect(types()).toEqual(['down', 'drag-start'])
  })

  it('Select takes a press on a shape: pressing-shape, captured on the Artboard', () => {
    const h = harness('select')

    h.down([4, 4], {}, h.shape)

    expect(h.capture.setCapture).toHaveBeenCalledWith(1)
    expect(h.store.get(toolStateAtom(selectTool))).toMatchObject({ s: 'pressing-shape', id: 's1' })
  })
})

describe('Canvas Input Dispatcher: one gesture at a time', () => {
  const PRESSES = [
    { press: 'handle', own: 'resize' },
    { press: 'shape', own: 'move' },
  ] as const

  function pressOnSelect(press: 'handle' | 'shape') {
    const h = harness('select')
    h.store.set(selectShapesCommand, ['s1'])
    const selectReduce = vi.spyOn(selectTool, 'reduce')
    const selectTypes = () => selectReduce.mock.calls.map(([, ev]) => ev.type)
    h.down([4, 4], {}, press === 'handle' ? h.handle : h.shape)
    const dragStart = () => {
      h.move([30, 30])
      h.scheduler.flush()
    }
    return { h, selectTypes, dragStart }
  }

  it.each(PRESSES)(
    'press on a $press, then a nudge key: only Select’s $own is active at drag-start',
    ({ press, own }) => {
      const { h, selectTypes, dragStart } = pressOnSelect(press)

      expect(sendKeyToActiveTool(h.store, keyDown('ArrowRight') as KeyEvent)).toBe(false)
      dragStart()

      expect(selectTypes()).toEqual(['down', 'drag-start'])
      expect(h.store.get(activeGestureAtom)).toMatchObject({ kind: own })
      expect(h.store.get(toolStateAtom(rectTool))).toEqual(rectTool.initial)
    },
  )

  it.each(PRESSES)(
    'press on a $press, then a second press: only Select’s $own is active at drag-start',
    ({ press, own }) => {
      const { h, selectTypes, dragStart } = pressOnSelect(press)

      h.down([20, 20], { pointerId: 2 }, h.shape)
      h.down([20, 20], { pointerId: 2 }, h.artboard)
      dragStart()

      expect(selectTypes()).toEqual(['down', 'drag-start'])
      expect(h.store.get(activeGestureAtom)).toMatchObject({ kind: own })
      expect(h.store.get(toolStateAtom(rectTool))).toEqual(rectTool.initial)
    },
  )

  it.each(PRESSES)(
    'press on a $press, then a tool switch: no gesture is active at drag-start',
    ({ press }) => {
      const { h, selectTypes, dragStart } = pressOnSelect(press)

      switchTool(h.store, 'rect')
      dragStart()

      expect(selectTypes()).toEqual(['down', 'cancel'])
      expect(h.types()).toEqual([])
      expect(h.store.get(toolStateAtom(selectTool))).toEqual(selectTool.initial)
      expect(h.store.get(toolStateAtom(rectTool))).toEqual(rectTool.initial)
      expect(h.store.get(activeGestureAtom)).toBeNull()

      expect(sendKeyToActiveTool(h.store, keyDown('ArrowRight') as KeyEvent)).toBe(true)
      expect(h.store.get(activeGestureAtom)).toMatchObject({ kind: 'nudge' })
    },
  )
})

describe('Canvas Input Dispatcher: a throwing transition', () => {
  it('a throwing reducer resets the tool to initial, releases the capture and rethrows', () => {
    const h = harness()
    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    h.reduce.mockImplementationOnce(() => {
      throw new Error('reducer bug')
    })
    h.move([40, 40])

    expect(() => {
      h.scheduler.flush()
    }).toThrow('reducer bug')
    expect(h.store.get(toolStateAtom(rectTool))).toEqual(rectTool.initial)
    expect(h.store.get(drawDraftAtom)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.move([50, 50])
    h.scheduler.flush()
    h.up([50, 50])

    expect(h.types()).toEqual(['down', 'drag-start', 'drag'])
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('a throwing commit resets the tool to initial, releases the capture and rethrows', () => {
    const h = harness()
    const throwing = atom(null, () => {
      throw new Error('commit bug')
    })
    h.down([10, 10])
    h.move([30, 30])
    h.scheduler.flush()
    h.reduce.mockImplementationOnce((state) => ({
      state: { ...state },
      commits: [commit(throwing, undefined)],
    }))
    h.move([40, 40])

    expect(() => {
      h.scheduler.flush()
    }).toThrow('commit bug')
    expect(h.store.get(toolStateAtom(rectTool))).toEqual(rectTool.initial)
    expect(h.store.get(drawDraftAtom)).toBeNull()
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.up([50, 50])

    expect(h.types()).toEqual(['down', 'drag-start', 'drag'])
    expect(h.store.get(activeIconAtom).shapes).toHaveLength(1)
  })

  it('a throwing down leaves no press behind: the next press starts fresh', () => {
    const h = harness()
    h.reduce.mockImplementationOnce(() => {
      throw new Error('down bug')
    })

    expect(() => h.down([10, 10])).toThrow('down bug')
    expect(h.capture.releaseCapture).toHaveBeenCalledWith(1)

    h.down([20, 20])
    h.up([20, 20])

    expect(h.types()).toEqual(['down', 'down', 'up'])
  })
})

describe('Canvas Input Dispatcher: hover', () => {
  function hoverHarness() {
    const h = harness('select')
    const reduce = vi.spyOn(selectTool, 'reduce')
    const sent = () => reduce.mock.calls.map(([, ev]) => ev)
    const over = (target: Element, [x, y]: [number, number]) =>
      firePointer(target, 'pointermove', { clientX: x, clientY: y, buttons: 0 })
    return { ...h, sent, over }
  }

  it('G-03: hover reaches the tool at most once per frame, with the latest point and hit', () => {
    const h = hoverHarness()

    h.over(h.artboard, [2, 2])
    h.over(h.shape, [4, 4])
    h.over(h.shape, [6, 6])
    expect(h.sent()).toEqual([])
    expect(h.scheduler.pending()).toBe(1)

    h.scheduler.flush()

    expect(h.sent()).toEqual([
      expect.objectContaining({
        type: 'hover',
        hit: { kind: 'shape', id: 's1' },
        point: { x: 3, y: 3 },
        screen: { x: 6, y: 6 },
      }),
    ])
  })

  it('H-01: a hover over a shape sets the hover of an idle Select', () => {
    const h = hoverHarness()

    h.over(h.shape, [2, 2])
    h.scheduler.flush()

    expect(h.store.get(toolStateAtom(selectTool))).toEqual({ s: 'idle', hover: 's1' })
  })

  it('moves while a pointer is pressed produce no hover, below the threshold included', () => {
    const h = hoverHarness()
    h.down([10, 10])

    h.move([11, 10])
    h.scheduler.flush()
    h.move([40, 40])
    h.scheduler.flush()
    h.up([40, 40])

    expect(ofType(h.sent(), 'hover')).toEqual([])
  })

  it('a button still held after a cancel produces no hover', () => {
    const h = hoverHarness()
    h.down([10, 10])
    window.dispatchEvent(new Event('blur'))

    h.move([40, 40])
    h.scheduler.flush()

    expect(ofType(h.sent(), 'hover')).toEqual([])
  })

  it('a press drops a hover still waiting for its frame', () => {
    const h = hoverHarness()
    h.over(h.shape, [2, 2])

    h.down([2, 2], {}, h.shape)
    h.scheduler.flush()

    expect(ofType(h.sent(), 'hover')).toEqual([])
  })

  it('H-05: pointerleave sends leave at once and drops a pending hover', () => {
    const h = hoverHarness()
    h.over(h.shape, [2, 2])
    h.scheduler.flush()
    h.over(h.shape, [3, 3])

    firePointer(h.artboard, 'pointerleave', { buttons: 0 })
    h.scheduler.flush()

    expect(h.sent().map((ev) => ev.type)).toEqual(['hover', 'leave'])
    expect(h.store.get(toolStateAtom(selectTool))).toEqual({ s: 'idle' })
  })

  it('H-05: pointerleave from a shape inside the Artboard keeps the hover', () => {
    const h = hoverHarness()
    h.over(h.shape, [2, 2])
    h.scheduler.flush()
    h.over(h.shape, [3, 3])

    firePointer(h.shape, 'pointerleave', { buttons: 0 })
    h.scheduler.flush()

    expect(ofType(h.sent(), 'leave')).toEqual([])
    expect(h.sent().map((ev) => ev.type)).toEqual(['hover', 'hover'])
  })

  it('H-05: a move onto chrome inside the Artboard sends leave', () => {
    const h = hoverHarness()
    h.over(h.shape, [2, 2])
    h.scheduler.flush()

    h.over(h.chrome, [5, 5])
    h.scheduler.flush()

    expect(h.sent().map((ev) => ev.type)).toEqual(['hover', 'leave'])
  })

  it('pointerleave during a press sends nothing', () => {
    const h = hoverHarness()
    h.down([10, 10])

    firePointer(h.artboard, 'pointerleave')

    expect(ofType(h.sent(), 'leave')).toEqual([])
  })
})
