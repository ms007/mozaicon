import { createStore } from 'jotai'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { activeToolAtom } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'
import type { ToolId } from '@/features/toolbar/tools/types'
import { activeIconAtom } from '@/store/atoms/project'
import { makeIcon } from '@/test/fixtures/shapes'
import { down, hover } from '@/test/toolEvents'

import { cancelActiveTool, canvasCursorAtom, isActiveToolBusy, switchTool } from './activeTool'
import { sendToolEvent, toolStateAtom } from './applyTransition'

function storeWith(tool: ToolId) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([]))
  switchTool(store, tool)
  return store
}

function pressRect(store: ReturnType<typeof storeWith>) {
  sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('switchTool', () => {
  it('sends cancel(deactivate) to a busy tool, then switches', () => {
    const store = storeWith('rect')
    pressRect(store)
    const reduce = vi.spyOn(rectTool, 'reduce')

    switchTool(store, 'select')

    expect(reduce).toHaveBeenCalledWith(
      expect.anything(),
      { type: 'cancel', reason: 'deactivate' },
      expect.anything(),
    )
    expect(store.get(toolStateAtom(rectTool))).toEqual({ s: 'idle' })
    expect(store.get(activeToolAtom)).toBe('select')
    expect(store.get(activeIconAtom).shapes).toEqual([])
  })

  it('switches an idle tool without sending anything', () => {
    const store = storeWith('select')
    const reduce = vi.spyOn(rectTool, 'reduce')

    switchTool(store, 'rect')

    expect(reduce).not.toHaveBeenCalled()
    expect(store.get(activeToolAtom)).toBe('rect')
  })
})

describe('switchTool and hover', () => {
  it('drops the hover of the tool it switches away from, so no stale hover returns', () => {
    const store = storeWith('select')
    sendToolEvent(store, selectTool, hover([1, 1], { kind: 'shape', id: 's1' }), {
      oneShot: false,
    })

    switchTool(store, 'rect')
    switchTool(store, 'select')

    expect(store.get(toolStateAtom(selectTool))).toEqual({ s: 'idle' })
  })
})

describe('cancelActiveTool', () => {
  it('cancels a busy tool and reports it', () => {
    const store = storeWith('rect')
    pressRect(store)

    expect(isActiveToolBusy(store.get)).toBe(true)
    expect(cancelActiveTool(store, 'escape')).toBe(true)
    expect(isActiveToolBusy(store.get)).toBe(false)
    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('does nothing when no tool is busy', () => {
    expect(cancelActiveTool(storeWith('rect'), 'escape')).toBe(false)
    expect(cancelActiveTool(storeWith('select'), 'escape')).toBe(false)
  })
})

describe('canvasCursorAtom', () => {
  it("is the active tool's cursor(state)", () => {
    expect(storeWith('rect').get(canvasCursorAtom)).toBe('crosshair')
  })

  it('is the default cursor for Select', () => {
    expect(storeWith('select').get(canvasCursorAtom)).toBe('default')
  })
})
