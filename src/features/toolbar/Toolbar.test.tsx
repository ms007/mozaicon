import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { activeIconAtom } from '@/store/atoms/project'
import type { Icon } from '@/types/shapes'

import { createToolbarActions } from './actions'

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

describe('Toolbar', () => {
  it('clicking rect activates the rect tool', () => {
    const store = makeStore()
    const actions = createToolbarActions(store)

    actions.handleChange('rect')

    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('clicking rect does not insert a shape', () => {
    const store = makeStore()
    const actions = createToolbarActions(store)

    actions.handleChange('rect')

    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
  })

  it('re-clicking the already-active tool is a no-op', () => {
    const store = makeStore()
    switchTool(store, 'rect')
    const actions = createToolbarActions(store)

    actions.handleChange('rect')

    expect(store.get(activeToolAtom)).toBe('rect')
    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
  })

  it('handleChange switches between registered tools', () => {
    const store = makeStore()
    const actions = createToolbarActions(store)

    actions.handleChange('rect')
    expect(store.get(activeToolAtom)).toBe('rect')

    actions.handleChange('select')
    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('handleChange ignores an unregistered tool id', () => {
    const store = makeStore()
    const actions = createToolbarActions(store)

    actions.handleChange('ellipse')
    expect(store.get(activeToolAtom)).toBe('select')
  })
})
