import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { activeIconAtom } from '@/store/atoms/project'
import type { Icon } from '@/types/shapes'

import { createToolbarBindings } from './bindings'

const emptyDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [],
}

function makeStore(doc: Icon = emptyDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

function binding(bindings: ReturnType<typeof createToolbarBindings>, id: string) {
  const found = bindings.find((b) => b.id === id)
  if (!found) throw new Error(`binding ${id} missing`)
  return found
}

describe('toolbar bindings', () => {
  it('produces one binding per tool: V for Select, R for Rect', () => {
    const store = makeStore()
    const bindings = createToolbarBindings(store)

    expect(bindings.map((b) => [b.id, b.key, b.hint])).toEqual([
      ['tool.select.activate', 'V', 'V'],
      ['tool.rect.activate', 'R', 'R'],
    ])
  })

  it('invoking the rect binding activates the rect tool but does not add a shape', () => {
    const store = makeStore()
    const bindings = createToolbarBindings(store)

    binding(bindings, 'tool.rect.activate').run()

    expect(store.get(activeToolAtom)).toBe('rect')
    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
  })

  it('K-04: invoking the select binding switches back to Select', () => {
    const store = makeStore()
    switchTool(store, 'rect')
    const bindings = createToolbarBindings(store)

    binding(bindings, 'tool.select.activate').run()

    expect(store.get(activeToolAtom)).toBe('select')
  })
})
