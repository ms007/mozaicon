import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import { effectiveHoveredShapeIdAtom, hoveredShapeIdAtom } from '@/store/atoms/hover'
import { activeIconAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { cancel, down, dragStart, drive, hover, up } from '@/test/toolEvents'

import { rectTool } from './rect'
import { selectTool } from './select'

const a = makeRect({ id: 'a', x: 0, y: 0, width: 4, height: 4 })
const b = makeRect({ id: 'b', x: 10, y: 10, width: 4, height: 4 })
const locked = makeRect({ id: 'locked', x: 0, y: 6, width: 4, height: 4, locked: true })
const hidden = makeRect({ id: 'hidden', x: 6, y: 0, width: 4, height: 4, visible: false })

const onShape = (id: string) => ({ kind: 'shape', id }) as const

function setup(selection: string[] = []) {
  const store = createStore()
  store.set(activeIconAtom, makeIcon([a, b, locked, hidden]))
  if (selection.length > 0) store.set(selectShapesCommand, selection)
  const tool = drive(selectTool, store)
  return { store, tool, hovered: () => store.get(effectiveHoveredShapeIdAtom) }
}

describe('Select tool: canvas hover', () => {
  it('H-01: hover over a selectable, unselected shape highlights it', () => {
    const { tool, hovered } = setup()

    tool.send(hover([1, 1], onShape('a')))

    expect(tool.state()).toEqual({ s: 'idle', hover: 'a' })
    expect(hovered()).toBe('a')
  })

  it('an unchanged hover returns the same state object', () => {
    const { tool } = setup()
    tool.send(hover([1, 1], onShape('a')))
    const hovering = tool.state()

    tool.send(hover([2, 2], onShape('a')))

    expect(tool.state()).toBe(hovering)
  })

  it('a hover over nothing while nothing is hovered stores nothing', () => {
    const { tool } = setup()
    const idle = tool.state()

    tool.send(hover([30, 30]))
    tool.send({ type: 'leave' })

    expect(tool.state()).toBe(idle)
  })

  it('H-01: moving onto another shape moves the highlight', () => {
    const { tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))

    tool.send(hover([11, 11], onShape('b')))

    expect(hovered()).toBe('b')
  })

  it('H-02: a selected shape gets no highlight', () => {
    const { tool, hovered } = setup(['a'])

    tool.send(hover([1, 1], onShape('a')))

    expect(hovered()).toBeNull()
  })

  it('H-02: a locked or hidden shape gets no highlight', () => {
    const { tool, hovered } = setup()

    tool.send(hover([1, 7], onShape('locked')))
    expect(hovered()).toBeNull()

    tool.send(hover([7, 1], onShape('hidden')))
    expect(hovered()).toBeNull()
  })

  it('H-02: empty canvas and a handle clear the highlight', () => {
    const { tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))

    tool.send(hover([30, 30]))
    expect(hovered()).toBeNull()

    tool.send(hover([1, 1], onShape('a')))
    tool.send(hover([4, 4], { kind: 'handle', position: 'se' }))
    expect(hovered()).toBeNull()
  })

  it('H-05: leave clears the highlight', () => {
    const { tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))

    tool.send({ type: 'leave' })

    expect(tool.state()).toEqual({ s: 'idle' })
    expect(hovered()).toBeNull()
  })

  it('H-04: a press on empty canvas clears the hover, and a busy tool ignores hover', () => {
    const { tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('b')))

    tool.send(down([30, 30]))
    expect(hovered()).toBeNull()
    tool.send(dragStart([30, 30], [32, 32]))
    tool.send(hover([11, 11], onShape('b')))
    expect(hovered()).toBeNull()

    tool.send(up([32, 32], { wasDrag: true }))
    expect(tool.state()).toEqual({ s: 'idle' })
    expect(hovered()).toBeNull()
  })

  it('H-04: a pressed shape keeps its highlight until the click selects it', () => {
    const { store, tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))

    tool.send(down([1, 1], { hit: onShape('a') }))
    expect(hovered()).toBe('a')

    tool.send(up([1, 1]))
    expect(hovered()).toBeNull()
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('H-04: a drag replaces the highlight of the pressed shape with its pending selection', () => {
    const { store, tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))
    tool.send(down([1, 1], { hit: onShape('a') }))

    tool.send(dragStart([1, 1], [5, 5], { hit: onShape('a') }))

    expect(hovered()).toBeNull()
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
  })

  it('H-04: every transition into idle clears the hover, a cancel included', () => {
    const { tool } = setup()
    tool.send(hover([1, 1], onShape('b')))
    tool.send(down([1, 1], { hit: onShape('b') }))

    tool.send(cancel())

    expect(tool.state()).toEqual({ s: 'idle' })
  })
})

describe('canvas hover and the active tool', () => {
  it('H-03: a draw tool drops hover and shows no highlight', () => {
    const { store, tool, hovered } = setup()
    tool.send(hover([1, 1], onShape('a')))
    switchTool(store, 'rect')
    const rect = drive(rectTool, store)
    const idle = rect.state()

    rect.send(hover([11, 11], onShape('b')))

    expect(rect.state()).toBe(idle)
    expect(hovered()).toBeNull()
  })
})

describe('layers-panel hover', () => {
  it('H-06: the layer row of a selectable shape highlights it on the canvas', () => {
    const { store, hovered } = setup()

    store.set(hoveredShapeIdAtom, 'b')

    expect(hovered()).toBe('b')
  })

  it('H-06: the layer row of a locked shape highlights nothing on the canvas', () => {
    const { store, hovered } = setup()

    store.set(hoveredShapeIdAtom, 'locked')

    expect(hovered()).toBeNull()
  })
})
