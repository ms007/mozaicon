import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { previewSelectedIdsAtom } from '@/store/atoms/gestures/marquee'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { down, drag, dragStart, drive } from '@/test/toolEvents'

import { marqueeGestureOf } from './marqueeFragment'
import { selectTool } from './select'

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4 })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4 })
const c = makeRect({ id: 'c', x: 20, y: 0, width: 4, height: 4 })
const locked = makeRect({ id: 'locked', x: 0, y: 6, width: 4, height: 4, locked: true })

const SHIFT = { mods: { shift: true } }

function setup(selection: string[] = []) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b, c, locked]))
  if (selection.length > 0) store.set(selectShapesCommand, selection)
  return { store, tool: drive(selectTool, store) }
}

describe('marquee: marqueeGestureOf', () => {
  it('is null in pressing-empty', () => {
    const { store, tool } = setup()
    tool.send(down([30, 30]))
    expect(marqueeGestureOf(tool.state(), store.get)).toBeNull()
  })

  it('is a marquee with the rect and the shapes it would select in marquee', () => {
    const { store, tool } = setup()
    tool.send(down([-1, -1]))
    tool.send(dragStart([-1, -1], [5, 12]))
    tool.send(drag([11, 12]))

    const gesture = marqueeGestureOf(tool.state(), store.get)

    expect(gesture).toEqual({
      kind: 'marquee',
      rect: { x: -1, y: -1, width: 12, height: 13 },
      previewIds: ['a', 'b'],
      additive: false,
    })
    expect(gesture).toMatchObject({ previewIds: store.get(previewSelectedIdsAtom) })
  })

  it('an additive marquee previews the symmetric difference with the base selection', () => {
    const { store, tool } = setup(['a', 'c'])
    tool.send(down([-1, -1], SHIFT))
    tool.send(dragStart([-1, -1], [11, 12], SHIFT))

    const gesture = marqueeGestureOf(tool.state(), store.get)

    expect(gesture).toEqual({
      kind: 'marquee',
      rect: { x: -1, y: -1, width: 12, height: 13 },
      previewIds: ['c', 'b'],
      additive: true,
    })
    expect(gesture).toMatchObject({ previewIds: store.get(previewSelectedIdsAtom) })
  })

  it('previews no shape for a marquee over empty canvas', () => {
    const { store, tool } = setup()
    tool.send(down([30, 30]))
    tool.send(dragStart([30, 30], [40, 40]))
    expect(marqueeGestureOf(tool.state(), store.get)).toMatchObject({ previewIds: [] })
    expect(store.get(previewSelectedIdsAtom)).toEqual([])
  })
})
