import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { seedSelection } from '@/test/seedSelection'

import { createCanvasBindings } from './bindings'

describe('canvas bindings', () => {
  it('canvas.escape keeps its hint and runs the dispatcher’s Escape ladder', () => {
    const store = createStore()
    store.set(activeIconAtom, makeIcon([makeRect({ id: 's1' })]))
    seedSelection(store, ['s1'])
    const escape = createCanvasBindings(store).find((b) => b.id === 'canvas.escape')

    expect(escape).toMatchObject({ key: 'Escape', hint: 'Esc' })
    escape?.run()

    expect(store.get(selectedIdsAtom)).toEqual([])
  })
})
