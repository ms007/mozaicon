import { createStore } from 'jotai'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { activeToolAtom } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import type { ToolId } from '@/features/toolbar/tools/types'
import { activeIconAtom } from '@/store/atoms/project'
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

describe('owns', () => {
  it('Rect owns every hit', () => {
    expect(owns('rect', { kind: 'empty' })).toBe(true)
    expect(owns('rect', { kind: 'shape', id: 'a' })).toBe(true)
    expect(owns('rect', { kind: 'handle', position: 'se' })).toBe(true)
  })

  it('Select owns empty canvas, its shape and handle presses still run on the old hooks', () => {
    expect(owns('select', { kind: 'empty' })).toBe(true)
    expect(owns('select', { kind: 'shape', id: 'a' })).toBe(false)
    expect(owns('select', { kind: 'handle', position: 'se' })).toBe(false)
  })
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
