import { atom, createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import type { CanvasEvent } from '@/features/canvas/input/events'
import { commit, stay, to, type Tool, type Transition } from '@/features/toolbar/tools/types'
import { activeHistoryAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { addShapeCommand } from '@/store/commands/addShape'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'

import { applyTransition, sendToolEvent, toolStateAtom } from './applyTransition'

type StubState = { s: 'idle' } | { s: 'busy'; n: number }

function stubTool(reduce: Tool<StubState>['reduce']): Tool<StubState> {
  return {
    id: 'rect',
    initial: { s: 'idle' },
    reduce,
    isBusy: (state) => state.s !== 'idle',
    gesture: () => null,
    capturesKey: () => false,
    dragThreshold: () => 3,
    hoveredId: () => null,
    cursor: () => 'default',
  }
}

const idleTool = stubTool((state) => stay(state))
const leave: CanvasEvent = { type: 'leave' }

function storeWithIcon() {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([makeRect({ id: 'a' }), makeRect({ id: 'b', x: 20 })]))
  return store
}

function rect(id: string) {
  return {
    type: 'rect' as const,
    id,
    x: 1,
    y: 1,
    width: 2,
    height: 2,
    fill: '#000',
    stroke: 'none',
    strokeWidth: 1,
  }
}

describe('toolStateAtom', () => {
  it("starts at the tool's initial state", () => {
    const store = createStore()
    expect(store.get(toolStateAtom(idleTool))).toEqual({ s: 'idle' })
  })

  it('gives each tool its own atom', () => {
    const other = stubTool((state) => stay(state))
    expect(toolStateAtom(other)).not.toBe(toolStateAtom(idleTool))
    expect(toolStateAtom(idleTool)).toBe(toolStateAtom(idleTool))
  })
})

describe('applyTransition', () => {
  it('writes the tool state before it applies the first commit', () => {
    const store = storeWithIcon()
    const tool = stubTool((state) => stay(state))
    const seen: string[] = []
    const probe = atom(null, (get) => {
      seen.push(get(toolStateAtom(tool)).s)
    })

    applyTransition(store, tool, to<StubState>({ s: 'busy', n: 1 }, commit(probe, null)), {
      oneShot: false,
    })

    expect(seen).toEqual(['busy'])
  })

  it('applies the commits in list order', () => {
    const store = storeWithIcon()
    const order: number[] = []
    const probe = atom(null, (_get, _set, n: number) => {
      order.push(n)
    })

    applyTransition(
      store,
      idleTool,
      stay<StubState>({ s: 'idle' }, commit(probe, 1), commit(probe, 2), commit(probe, 3)),
      {
        oneShot: false,
      },
    )

    expect(order).toEqual([1, 2, 3])
  })

  it('applies a real command with its payload', () => {
    const store = storeWithIcon()
    applyTransition(
      store,
      idleTool,
      stay<StubState>({ s: 'idle' }, commit(selectShapesCommand, ['b'])),
      {
        oneShot: false,
      },
    )
    expect(store.get(activeHistoryAtom).undo).toHaveLength(1)
  })

  it('stores nothing when the transition keeps the same state object', () => {
    const store = createStore()
    const tool = stubTool((state) => stay(state))
    const before = store.get(toolStateAtom(tool))
    let notified = 0
    store.sub(toolStateAtom(tool), () => notified++)

    applyTransition(store, tool, stay(before), { oneShot: false })

    expect(notified).toBe(0)
  })

  describe('one-shot compare', () => {
    it('reports completion when a one-shot transition changes the active icon', () => {
      const store = storeWithIcon()
      const result = applyTransition(
        store,
        idleTool,
        stay<StubState>({ s: 'idle' }, commit(addShapeCommand, rect('n'))),
        {
          oneShot: true,
        },
      )
      expect(result.completed).toBe(true)
    })

    it('does not report completion for a sticky tool', () => {
      const store = storeWithIcon()
      const result = applyTransition(
        store,
        idleTool,
        stay<StubState>({ s: 'idle' }, commit(addShapeCommand, rect('n'))),
        {
          oneShot: false,
        },
      )
      expect(result.completed).toBe(false)
    })

    it('does not report completion when the active icon keeps its reference', () => {
      const store = storeWithIcon()
      const result = applyTransition(
        store,
        idleTool,
        stay<StubState>({ s: 'idle' }, commit(selectShapesCommand, ['a'])),
        {
          oneShot: true,
        },
      )
      expect(result.completed).toBe(false)
    })

    it('does not report completion for a transition without commits', () => {
      const store = storeWithIcon()
      const result = applyTransition(store, idleTool, to<StubState>({ s: 'busy', n: 1 }), {
        oneShot: true,
      })
      expect(result.completed).toBe(false)
    })
  })
})

describe('sendToolEvent', () => {
  it('reduces from the stored state and stores the result', () => {
    const store = createStore()
    const tool = stubTool((state) =>
      state.s === 'idle'
        ? to<StubState>({ s: 'busy', n: 1 })
        : to<StubState>({ s: 'busy', n: state.n + 1 }),
    )

    sendToolEvent(store, tool, leave, { oneShot: false })
    sendToolEvent(store, tool, leave, { oneShot: false })

    expect(store.get(toolStateAtom(tool))).toEqual({ s: 'busy', n: 2 })
  })

  it('hands the reducer a read that sees the store before the transition', () => {
    const store = storeWithIcon()
    const reads: number[] = []
    const tool = stubTool((state, _ev, read): Transition<StubState> => {
      reads.push(read(activeIconAtom).shapes.length)
      return stay(state, commit(addShapeCommand, rect('n')))
    })

    sendToolEvent(store, tool, leave, { oneShot: false })
    sendToolEvent(store, tool, leave, { oneShot: false })

    expect(reads).toEqual([2, 3])
  })

  it('returns the one-shot result of the transition', () => {
    const store = storeWithIcon()
    const tool = stubTool((state) => stay(state, commit(addShapeCommand, rect('n'))))
    expect(sendToolEvent(store, tool, leave, { oneShot: true })).toEqual({ completed: true })
  })
})
