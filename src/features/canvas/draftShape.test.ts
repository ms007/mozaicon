import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { rectTool } from '@/features/toolbar/tools/rect'
import { styleDefaultsAtom } from '@/store/atoms/style-defaults'
import { activateTool } from '@/test/fixtures/activate'
import { down, drag, dragStart, drive, up } from '@/test/toolEvents'

import { draftShapeAtom } from './draftShape'

const SHIFT = { mods: { shift: true } }

function setup() {
  const store = createStore()
  activateTool(store, rectTool.id)
  const { send } = drive(rectTool, store, { oneShot: true })
  const draft = () => store.get(draftShapeAtom)
  return { store, send, draft }
}

function startDrawing({ send }: ReturnType<typeof setup>) {
  send(down([2, 3]))
  send(dragStart([2, 3], [4, 4]))
}

describe('draftShapeAtom', () => {
  it('is the drawn shape while drawing and null before and after', () => {
    const t = setup()
    expect(t.draft()).toBeNull()
    startDrawing(t)
    t.send(drag([10, 9]))
    expect(t.draft()).toMatchObject({ type: 'rect', x: 2, y: 3, width: 8, height: 6 })
    t.send(up([10, 9], { wasDrag: true }))
    expect(t.draft()).toBeNull()
  })

  it('keeps the same draft object while the geometry does not change', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([10, 5], SHIFT))
    const first = t.draft()
    expect(first).toMatchObject({ width: 8, height: 8 })
    t.send(drag([10, 7], SHIFT))
    expect(t.draft()).toBe(first)
  })

  it('follows a change of the geometry or the style defaults', () => {
    const t = setup()
    startDrawing(t)
    t.send(drag([10, 9]))
    t.send(drag([11, 9]))
    expect(t.draft()).toMatchObject({ width: 9 })
    t.store.set(styleDefaultsAtom, (styles) => ({ ...styles, fill: '#ff0000' }))
    expect(t.draft()).toMatchObject({ fill: '#ff0000' })
  })
})
