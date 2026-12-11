import { createStore } from 'jotai'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { rectTool } from '@/features/toolbar/tools/rect'
import { activeIconAtom } from '@/store/atoms/project'
import { activeToolAtom } from '@/store/atoms/tool'
import { makeIcon } from '@/test/fixtures/shapes'
import { down } from '@/test/toolEvents'

import {
  cancelActiveTool,
  canvasCursorAtom,
  isActiveToolBusy,
  owns,
  switchTool,
} from './activeTool'
import { sendToolEvent, toolStateAtom } from './applyTransition'

function storeWith(tool: string | null) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([]))
  store.set(activeToolAtom, tool)
  return store
}

function pressRect(store: ReturnType<typeof storeWith>) {
  sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('owns', () => {
  it('Rect owns every hit', () => {
    expect(owns('rect', { kind: 'empty' })).toBe(true)
    expect(owns('rect', { kind: 'shape', id: 'a' })).toBe(true)
    expect(owns('rect', { kind: 'handle', position: 'se' })).toBe(true)
  })

  it('Select owns nothing yet, its gestures run on the old hooks', () => {
    expect(owns(null, { kind: 'empty' })).toBe(false)
    expect(owns(null, { kind: 'shape', id: 'a' })).toBe(false)
  })
})

describe('switchTool', () => {
  it('sends cancel(deactivate) to a busy tool, then switches', () => {
    const store = storeWith('rect')
    pressRect(store)
    const reduce = vi.spyOn(rectTool, 'reduce')

    switchTool(store, null)

    expect(reduce).toHaveBeenCalledWith(
      expect.anything(),
      { type: 'cancel', reason: 'deactivate' },
      expect.anything(),
    )
    expect(store.get(toolStateAtom(rectTool))).toEqual({ s: 'idle' })
    expect(store.get(activeToolAtom)).toBeNull()
    expect(store.get(activeIconAtom).shapes).toEqual([])
  })

  it('switches an idle tool without sending anything', () => {
    const store = storeWith(null)
    const reduce = vi.spyOn(rectTool, 'reduce')

    switchTool(store, 'rect')

    expect(reduce).not.toHaveBeenCalled()
    expect(store.get(activeToolAtom)).toBe('rect')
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
    expect(cancelActiveTool(storeWith(null), 'escape')).toBe(false)
  })
})

describe('canvasCursorAtom', () => {
  it("is the active tool's cursor(state)", () => {
    expect(storeWith('rect').get(canvasCursorAtom)).toBe('crosshair')
  })

  it('is unset for Select until Select is a tool', () => {
    expect(storeWith(null).get(canvasCursorAtom)).toBeUndefined()
  })
})
