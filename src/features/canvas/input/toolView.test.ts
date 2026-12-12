import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { getToolById } from '@/features/toolbar/registry'
import { activeGestureAtom, activeToolHoverAtom } from '@/store/atoms/gestures/activeGesture'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { down, dragStart, hover, keyDown } from '@/test/toolEvents'

import { activeToolAtom, sendToTool, switchTool } from './activeTool'
import type { CanvasEvent } from './events'

function setup() {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4 })]))
  store.set(selectShapesCommand, ['a'])
  const send = (ev: CanvasEvent) => {
    const descriptor = getToolById(store.get(activeToolAtom))
    if (descriptor) sendToTool(store, descriptor, ev)
  }
  return { store, send }
}

describe('tool view', () => {
  it('shows no gesture and no hover while the active tool is idle', () => {
    const { store } = setup()
    expect(store.get(activeGestureAtom)).toBeNull()
    expect(store.get(activeToolHoverAtom)).toBeNull()
  })

  it('shows no gesture during a press', () => {
    const { store, send } = setup()
    send(down([1, 1], { hit: { kind: 'shape', id: 'a' } }))
    expect(store.get(activeGestureAtom)).toBeNull()
  })

  it("shows the active tool's gesture past the threshold", () => {
    const { store, send } = setup()
    send(down([1, 1], { hit: { kind: 'shape', id: 'a' } }))
    send(dragStart([1, 1], [3, 4], { hit: { kind: 'shape', id: 'a' } }))
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'move',
      draft: { ids: ['a'], dx: 2, dy: 3 },
    })
  })

  it('follows a tool switch: a nudge in the Rect tool is the active gesture', () => {
    const { store, send } = setup()
    switchTool(store, 'rect')
    send(keyDown('ArrowLeft'))
    expect(store.get(activeGestureAtom)).toEqual({
      kind: 'nudge',
      draft: { ids: ['a'], dx: -1, dy: 0 },
    })
  })

  it("shows the shape the active tool's idle state hovers", () => {
    const { store, send } = setup()
    send(hover([1, 1], { kind: 'shape', id: 'a' }))
    expect(store.get(activeToolHoverAtom)).toBe('a')
    switchTool(store, 'rect')
    expect(store.get(activeToolHoverAtom)).toBeNull()
  })
})
