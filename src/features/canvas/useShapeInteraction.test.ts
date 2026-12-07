import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { moveDraftAtom } from '@/store/atoms/gestures/move'
import { nudgeDraftAtom } from '@/store/atoms/gestures/nudge'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { undoCommand } from '@/store/commands/historyCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps } from '@/test/history'
import { renderHookWithStore } from '@/test/renderWithStore'
import { seedSelection } from '@/test/seedSelection'

import { createCanvasBindings } from './bindings'
import { useShapeInteraction } from './useShapeInteraction'

const testDoc = makeIcon([
  makeRect({ id: 's1', name: 'S1', width: 5, height: 5 }),
  makeRect({ id: 's2', name: 'S2', x: 5, y: 5, width: 5, height: 5 }),
  makeRect({ id: 'other', name: 'Other', x: 10, y: 10, width: 5, height: 5 }),
  makeRect({ id: 'locked', name: 'Locked', locked: true }),
  makeRect({ id: 'hidden', name: 'Hidden', visible: false }),
])

function makeSvgElement() {
  return { getScreenCTM: () => null } as unknown as SVGSVGElement
}

function makeManualScheduler() {
  let pending: FrameRequestCallback | null = null
  return {
    request(cb: FrameRequestCallback) {
      pending = cb
      return 1
    },
    cancel() {
      pending = null
    },
    flush() {
      const cb = pending
      pending = null
      cb?.(performance.now())
    },
    get hasPending() {
      return pending !== null
    },
  }
}

function pointerEvent(overrides: Partial<React.PointerEvent> = {}) {
  const stopPropagation = vi.fn()
  const setPointerCapture = vi.fn()
  const hasPointerCapture = vi.fn(() => true)
  const releasePointerCapture = vi.fn()
  const ownerSVGElement = makeSvgElement()

  const event = {
    button: 0,
    pointerId: 1,
    shiftKey: false,
    altKey: false,
    clientX: 0,
    clientY: 0,
    stopPropagation,
    currentTarget: { setPointerCapture, hasPointerCapture, releasePointerCapture },
    target: { ownerSVGElement },
    ...overrides,
  } as unknown as React.PointerEvent
  return { event, stopPropagation, setPointerCapture, releasePointerCapture }
}

function clickSequence(
  hook: ReturnType<typeof useShapeInteraction>,
  overrides: Partial<React.PointerEvent> = {},
) {
  const down = pointerEvent(overrides)
  hook.onPointerDown(down.event)
  const up = pointerEvent(overrides)
  hook.onPointerUp(up.event)
  return down
}

describe('useShapeInteraction — click-to-select', () => {
  it('replaces selection with shape id on plain click (pointerup)', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['other'])
      },
    )

    act(() => {
      clickSequence(result.current)
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('adds shape id to selection on shift-click when not selected', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s2', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      clickSequence(result.current, { shiftKey: true })
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
  })

  it('removes shape id from selection on shift-click when already selected', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 's2'])
      },
    )

    act(() => {
      clickSequence(result.current, { shiftKey: true })
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
  })

  it('calls stopPropagation on every primary pointerdown', () => {
    const scheduler = makeManualScheduler()
    const { result } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
    )

    const { event, stopPropagation } = pointerEvent()
    act(() => {
      result.current.onPointerDown(event)
    })

    expect(stopPropagation).toHaveBeenCalledTimes(1)
  })

  it('shift-click removes last selected item, leaving empty selection', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      clickSequence(result.current, { shiftKey: true })
    })

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('ignores non-primary button', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
    )

    const { event, stopPropagation } = pointerEvent({ button: 2 })
    act(() => {
      result.current.onPointerDown(event)
    })

    expect(store.get(selectedIdsAtom)).toEqual([])
    expect(stopPropagation).not.toHaveBeenCalled()
  })

  it('clicking the already-selected shape is a no-op (no history entry)', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        seedSelection(s, ['s1'])
      },
    )

    act(() => {
      clickSequence(result.current)
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    expect(countUndoSteps(store)).toBe(0)
  })

  it.each([
    { id: 'locked', shiftKey: false, why: 'locked shape' },
    { id: 'locked', shiftKey: true, why: 'shift+locked shape' },
    { id: 'hidden', shiftKey: false, why: 'hidden shape' },
    { id: 'hidden', shiftKey: true, why: 'shift+hidden shape' },
    { id: 'gone', shiftKey: false, why: 'missing shape' },
  ])('clicking $why leaves selection unchanged', ({ id, shiftKey }) => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction(id, scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      clickSequence(result.current, { shiftKey })
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('click A then click B produces two history entries; undo restores A', () => {
    const scheduler = makeManualScheduler()
    const { result, store, rerender } = renderHookWithStore(
      ({ id }: { id: string }) => useShapeInteraction(id, scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
      { initialProps: { id: 's1' } },
    )

    act(() => {
      clickSequence(result.current)
    })
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    expect(store.get(canUndoAtom)).toBe(true)

    rerender({ id: 's2' })
    act(() => {
      clickSequence(result.current)
    })
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(store.get(canUndoAtom)).toBe(true)

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('selection fires on pointerup not pointerdown', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['other'])
      },
    )

    const down = pointerEvent()
    act(() => {
      result.current.onPointerDown(down.event)
    })
    expect(store.get(selectedIdsAtom)).toEqual(['other'])

    const up = pointerEvent()
    act(() => {
      result.current.onPointerUp(up.event)
    })
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })
})

describe('useShapeInteraction — drag-to-move', () => {
  it('above-threshold drag on selected shape writes moveDraftAtom', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual({ ids: ['s1'], dx: 10, dy: 10 })
  })

  it('above-threshold drag on selected shape does not mutate selectedIdsAtom', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 's2'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
  })

  it('above-threshold drag on unselected shape selects it before writing moveDraftAtom', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s2', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s2'] }))
  })

  it('above-threshold drag with shift on unselected shape toggles before writing moveDraftAtom', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s2', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0, shiftKey: true }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s1', 's2'] }))
  })

  it('move set is the full current selection when shape is already selected', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 's2', 'other'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s1', 's2', 'other'] }))
  })

  it('pointerup clears moveDraftAtom and dispatches moveSelectionCommand', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 5 }).event)
    })

    expect(store.get(moveDraftAtom)).toBeNull()
    const doc = store.get(activeIconAtom)
    const shape = doc.shapes.find((s) => s.id === 's1')
    expect(shape?.x).toBe(10)
    expect(shape?.y).toBe(5)
  })

  it('undo after move restores document and selection', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    const docBefore = store.get(activeIconAtom)
    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 10 }).event)
    })

    store.set(undoCommand)
    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('sub-threshold movement does not trigger move draft', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 1, clientY: 1 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toBeNull()
  })

  it('exactly-at-threshold distance triggers move', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 3, clientY: 0 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).not.toBeNull()
  })

  it('onPointerMove without prior onPointerDown is a no-op', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 50, clientY: 50 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toBeNull()
  })

  it('onPointerUp without prior onPointerDown is a no-op', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    const docBefore = store.get(activeIconAtom)
    act(() => {
      result.current.onPointerUp(pointerEvent().event)
    })

    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('drag on locked shape does not set moveDraftAtom', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('locked', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 20 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toBeNull()
  })

  it('subsequent pointer-move events update draft to latest position', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 10, dy: 10 })

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 5, clientY: 3 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 5, dy: 3 })
  })

  it('sub-threshold moves still update draft after promotion', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
      result.current.onPointerMove(pointerEvent({ clientX: 1, clientY: 1 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 1, dy: 1 })
  })

  it('stops updating draft after external cancellation', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).not.toBeNull()

    store.set(moveDraftAtom, null)

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 20 }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toBeNull()
  })

  it('pointerup after external cancellation does not commit even at non-zero release', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    const docBefore = store.get(activeIconAtom)
    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    store.set(moveDraftAtom, null)

    act(() => {
      result.current.onPointerUp(pointerEvent({ clientX: 20, clientY: 15 }).event)
    })

    expect(store.get(activeIconAtom)).toBe(docBefore)
  })

  it('a frame still pending at external cancellation does not bring the draft back', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    const docBefore = store.get(activeIconAtom)
    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 20 }).event)
    })
    expect(scheduler.hasPending).toBe(true)

    store.set(moveDraftAtom, null)

    act(() => {
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toBeNull()

    act(() => {
      result.current.onPointerUp(pointerEvent({ clientX: 20, clientY: 20 }).event)
    })
    expect(store.get(activeIconAtom)).toBe(docBefore)
  })
})

describe('useShapeInteraction — axis-lock (Shift)', () => {
  it('Shift constrains motion to horizontal axis when |dx| >= |dy|', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual({ ids: ['s1'], dx: 10, dy: 0 })
  })

  it('Shift constrains motion to vertical axis when |dy| > |dx|', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 3, clientY: 10, shiftKey: true }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual({ ids: ['s1'], dx: 0, dy: 10 })
  })

  it('releasing Shift mid-gesture restores free motion', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 10, dy: 0 })

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: false }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 10, dy: 3 })
  })

  it('pressing Shift mid-gesture activates axis-lock', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: false }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 10, dy: 3 })

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
      scheduler.flush()
    })
    expect(store.get(moveDraftAtom)).toEqual({ ids: ['s1'], dx: 10, dy: 0 })
  })

  it('Shift-constrained drag commits axis-locked delta to document', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
    })

    const doc = store.get(activeIconAtom)
    const shape = doc.shapes.find((s) => s.id === 's1')
    expect(shape?.x).toBe(10)
    expect(shape?.y).toBe(0)
  })

  it('releasing Shift before commit applies unconstrained delta to document', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: true }).event)
      scheduler.flush()
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 3, shiftKey: false }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 3 }).event)
    })

    const doc = store.get(activeIconAtom)
    const shape = doc.shapes.find((s) => s.id === 's1')
    expect(shape?.x).toBe(10)
    expect(shape?.y).toBe(3)
  })
})

describe('useShapeInteraction — locked-shape filter', () => {
  it('pointerdown on a locked-only target blocks promotion (moveDraftAtom stays null)', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('locked', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 20 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toBeNull()
  })

  it('locked-only target still runs click-fallback selection on pointerup', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('locked', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
      },
    )

    act(() => {
      clickSequence(result.current)
    })

    expect(store.get(selectedIdsAtom)).toEqual([])
  })

  it('multi-selection with locked shape excludes locked from moveDraftAtom.ids', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 's2', 'locked'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s1', 's2'] }))
    expect(draft?.ids).not.toContain('locked')
  })

  it('multi-selection with hidden shape excludes hidden from moveDraftAtom.ids', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 'hidden'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s1'] }))
  })

  it('dragging non-locked shape in selection with only locked others moves only non-locked', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 'locked'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual(expect.objectContaining({ ids: ['s1'] }))
  })

  it('does not promote to a move while another gesture draft is active', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      store.set(nudgeDraftAtom, { ids: ['s1'], dx: 1, dy: 0 })
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).toBeNull()

    act(() => {
      store.set(nudgeDraftAtom, null)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      scheduler.flush()
    })

    expect(store.get(moveDraftAtom)).not.toBeNull()
  })

  it('commit after mixed selection moves only unlocked shapes in document', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1', 'locked'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 5 }).event)
    })

    const doc = store.get(activeIconAtom)
    const s1 = doc.shapes.find((s) => s.id === 's1')
    const locked = doc.shapes.find((s) => s.id === 'locked')
    expect(s1?.x).toBe(10)
    expect(s1?.y).toBe(5)
    expect(locked?.x).toBe(0)
    expect(locked?.y).toBe(0)
  })

  it('all-locked selection: pointerUp after drag attempt does not create history entry', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('locked', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        seedSelection(s, ['locked'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 20 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 20, clientY: 20 }).event)
    })

    expect(countUndoSteps(store)).toBe(0)
    expect(store.get(moveDraftAtom)).toBeNull()
  })
})

describe('useShapeInteraction — frame coalescing', () => {
  it('multiple pointer-move events before flush coalesce to one draft write', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 15 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 30, clientY: 25 }).event)
      scheduler.flush()
    })

    const draft = store.get(moveDraftAtom)
    expect(draft).toEqual({ ids: ['s1'], dx: 30, dy: 25 })
  })

  it('trailing-edge: pointerup before frame fires commits release coordinate (no snap-back)', () => {
    const scheduler = makeManualScheduler()
    const { result, store } = renderHookWithStore(
      () => useShapeInteraction('s1', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        s.set(selectShapesCommand, ['s1'])
      },
    )

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 10 }).event)
      // Frame is scheduled but NOT flushed — simulates pointerup racing the rAF
      result.current.onPointerUp(pointerEvent({ clientX: 15, clientY: 12 }).event)
    })

    expect(store.get(moveDraftAtom)).toBeNull()
    const doc = store.get(activeIconAtom)
    const shape = doc.shapes.find((s) => s.id === 's1')
    expect(shape?.x).toBe(15)
    expect(shape?.y).toBe(12)
  })
})

describe('useShapeInteraction — select-and-move', () => {
  function setupOnS2(initialSelection: string[]) {
    const scheduler = makeManualScheduler()
    const rendered = renderHookWithStore(
      () => useShapeInteraction('s2', scheduler),
      (s) => {
        s.set(activeIconAtom, testDoc)
        seedSelection(s, initialSelection)
      },
    )
    return { ...rendered, scheduler }
  }

  function shapeOf(store: ReturnType<typeof setupOnS2>['store'], id: string) {
    return store.get(activeIconAtom).shapes.find((s) => s.id === id)
  }

  it('dragging an unselected shape is one undo step restoring position and previous selection', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 5 }).event)
    })

    expect(shapeOf(store, 's2')).toMatchObject({ x: 15, y: 10 })
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(countUndoSteps(store)).toBe(1)

    store.set(undoCommand)
    expect(shapeOf(store, 's2')).toMatchObject({ x: 5, y: 5 })
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('Shift+dragging an unselected shape is one undo step restoring position and previous selection', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0, shiftKey: true }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 10, clientY: 5 }).event)
    })

    expect(shapeOf(store, 's1')).toMatchObject({ x: 10, y: 5 })
    expect(shapeOf(store, 's2')).toMatchObject({ x: 15, y: 10 })
    expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
    expect(countUndoSteps(store)).toBe(1)

    store.set(undoCommand)
    expect(shapeOf(store, 's1')).toMatchObject({ x: 0, y: 0 })
    expect(shapeOf(store, 's2')).toMatchObject({ x: 5, y: 5 })
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('a press without drag on an unselected shape stays one selection step', () => {
    const { result, store } = setupOnS2(['s1'])
    const docBefore = store.get(activeIconAtom)

    act(() => {
      clickSequence(result.current)
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(countUndoSteps(store)).toBe(1)

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('shows the pressed shape as selected and moves it with the Move Set during the drag', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
    })

    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(store.get(moveDraftAtom)).toEqual(
      expect.objectContaining({ ids: ['s2'], dx: 10, dy: 5 }),
    )
    expect(shapeOf(store, 's2')).toMatchObject({ x: 5, y: 5 })
  })

  it('Escape during the drag leaves the shape selected as one selection step, position unchanged', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])
    const docBefore = store.get(activeIconAtom)
    const escape = createCanvasBindings(store).find((b) => b.key === 'Escape')

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      escape?.run()
    })

    expect(store.get(moveDraftAtom)).toBeNull()
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])

    act(() => {
      result.current.onPointerMove(pointerEvent({ clientX: 20, clientY: 15 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 20, clientY: 15 }).event)
    })

    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(countUndoSteps(store)).toBe(1)

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['s1'])
  })

  it('pointercancel during the drag leaves the shape selected as one selection step', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])
    const docBefore = store.get(activeIconAtom)

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerCancel(pointerEvent().event)
    })

    expect(store.get(moveDraftAtom)).toBeNull()
    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(countUndoSteps(store)).toBe(1)
  })

  it('dragging back to the start point on an unselected shape commits only the selection step', () => {
    const { result, store, scheduler } = setupOnS2(['s1'])
    const docBefore = store.get(activeIconAtom)

    act(() => {
      result.current.onPointerDown(pointerEvent({ clientX: 0, clientY: 0 }).event)
      result.current.onPointerMove(pointerEvent({ clientX: 10, clientY: 5 }).event)
      scheduler.flush()
      result.current.onPointerUp(pointerEvent({ clientX: 0, clientY: 0 }).event)
    })

    expect(store.get(activeIconAtom)).toBe(docBefore)
    expect(store.get(selectedIdsAtom)).toEqual(['s2'])
    expect(countUndoSteps(store)).toBe(1)
  })
})
