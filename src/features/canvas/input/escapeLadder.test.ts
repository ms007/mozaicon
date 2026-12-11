import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { rectTool } from '@/features/toolbar/tools/rect'
import { selectTool } from '@/features/toolbar/tools/select'
import { drawToolDraftAtom } from '@/store/atoms/gestures/drawTool'
import { moveDraftAtom } from '@/store/atoms/gestures/move'
import { nudgeDraftAtom } from '@/store/atoms/gestures/nudge'
import { marqueeDraftAtom } from '@/store/atoms/marquee-draft'
import { activeIconAtom } from '@/store/atoms/project'
import { resizeDraftAtom } from '@/store/atoms/resize-draft'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { undoCommand } from '@/store/commands/historyCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { seedMarquee } from '@/test/fixtures/marquee'
import { seedMove } from '@/test/fixtures/move'
import { seedResize } from '@/test/fixtures/resize'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { down, dragStart, keyDown } from '@/test/toolEvents'

import { sendToolEvent, toolStateAtom } from './applyTransition'
import { runEscapeLadder } from './escapeLadder'

const testDoc = makeIcon([
  makeRect({ id: 's1', name: 'S1' }),
  makeRect({ id: 's2', name: 'S2', x: 10, y: 10 }),
])

function setup() {
  const store = createStore()
  store.set(activeIconAtom, testDoc)
  return {
    store,
    escape: {
      run: () => {
        runEscapeLadder(store)
      },
    },
  }
}

describe("the dispatcher's Escape ladder", () => {
  describe('K-01 rung 1: a busy tool → cancel(escape), nothing else', () => {
    it('cancels a Rect press below the threshold and keeps the tool and the selection', () => {
      const { store, escape } = setup()
      store.set(selectShapesCommand, ['s1'])
      switchTool(store, 'rect')
      sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
      const steps = countUndoSteps(store)

      escape.run()

      expect(store.get(toolStateAtom(rectTool))).toEqual({ s: 'idle' })
      expect(store.get(activeToolAtom)).toBe('rect')
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])
      expect(countUndoSteps(store)).toBe(steps)
    })

    it('cancels a Rect draw and leaves the shapes as they were', () => {
      const { store, escape } = setup()
      switchTool(store, 'rect')
      sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
      sendToolEvent(store, rectTool, dragStart([1, 1], [8, 8]), { oneShot: true })

      escape.run()

      expect(store.get(toolStateAtom(rectTool))).toEqual({ s: 'idle' })
      expect(store.get(activeIconAtom)).toEqual(testDoc)
      expect(store.get(activeToolAtom)).toBe('rect')
    })

    it('K-01..K-03: each Escape runs one rung — cancel, then Select, then clear', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1'])
      switchTool(store, 'rect')
      sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
      sendToolEvent(store, rectTool, dragStart([1, 1], [8, 8]), { oneShot: true })

      escape.run()
      expect(store.get(toolStateAtom(rectTool))).toEqual({ s: 'idle' })
      expect(store.get(activeToolAtom)).toBe('rect')
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])

      escape.run()
      expect(store.get(activeToolAtom)).toBe('select')
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])

      escape.run()
      expect(store.get(selectedIdsAtom)).toEqual([])
      expect(countUndoSteps(store)).toBe(1)
    })

    it('S-34: cancels a resize, keeps the geometry and the selection, writes no entry', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1', 's2'])
      seedResize(store, { s1: { x: 0, y: 0, width: 10, height: 10 } })

      escape.run()

      expect(store.get(resizeDraftAtom)).toBeNull()
      expect(store.get(activeIconAtom)).toBe(testDoc)
      expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
      expect(store.get(activeToolAtom)).toBe('select')
      expect(countUndoSteps(store)).toBe(0)
    })

    it('S-19: cancels a move of the selection and keeps the selection', () => {
      const { store, escape } = setup()
      store.set(selectShapesCommand, ['s1'])
      seedMove(store, { ids: ['s1'], dx: 10, dy: 5 })

      escape.run()

      expect(store.get(moveDraftAtom)).toBeNull()
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    })

    it('S-19: cancels a select-and-move and commits its pending selection as one step', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1'])
      seedMove(store, { ids: ['s2'], dx: 10, dy: 5, selection: ['s2'] })
      expect(store.get(selectedIdsAtom)).toEqual(['s2'])

      escape.run()

      expect(store.get(moveDraftAtom)).toBeNull()
      expect(store.get(activeIconAtom)).toBe(testDoc)
      expect(store.get(selectedIdsAtom)).toEqual(['s2'])
      expect(countUndoSteps(store)).toBe(1)
      expect(peekUndo(store).selection).toEqual(['s1'])
    })

    it('S-07: cancels a marquee and keeps the selection', () => {
      const { store, escape } = setup()
      store.set(selectShapesCommand, ['s1'])
      seedMarquee(store, {
        pointerId: 1,
        startScreen: { x: 0, y: 0 },
        startViewBox: { x: 0, y: 0 },
        current: { x: 20, y: 20 },
        additive: false,
        baseSelection: [],
      })

      escape.run()

      expect(store.get(marqueeDraftAtom)).toBeNull()
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    })

    it('K-08: cancels a nudge of Select and nothing else, the selection stays', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1'])
      sendToolEvent(store, selectTool, keyDown('ArrowRight'), { oneShot: false })
      expect(store.get(nudgeDraftAtom)).not.toBeNull()

      escape.run()

      expect(store.get(nudgeDraftAtom)).toBeNull()
      expect(store.get(activeIconAtom)).toBe(testDoc)
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])
      expect(countUndoSteps(store)).toBe(0)
    })

    it('K-08: cancels a nudge of Rect and keeps the tool active', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1'])
      switchTool(store, 'rect')
      sendToolEvent(store, rectTool, keyDown('ArrowRight'), { oneShot: true })

      escape.run()

      expect(store.get(nudgeDraftAtom)).toBeNull()
      expect(store.get(activeToolAtom)).toBe('rect')
      expect(store.get(activeIconAtom)).toBe(testDoc)
    })
  })

  describe('K-02 rung 2: a tool other than Select → switch to Select', () => {
    it('deactivates tool without clearing selection', () => {
      const { store, escape } = setup()
      switchTool(store, 'rect')
      store.set(selectShapesCommand, ['s1'])

      escape.run()

      expect(store.get(activeToolAtom)).toBe('select')
      expect(store.get(selectedIdsAtom)).toEqual(['s1'])
    })
  })

  describe('K-03 rung 3: Select with a selection → clear selection', () => {
    it('clears selection when no gesture and no tool active', () => {
      const { store, escape } = setup()
      store.set(selectShapesCommand, ['s1', 's2'])

      escape.run()

      expect(store.get(selectedIdsAtom)).toEqual([])
    })

    it('pushes a history entry when clearing a non-empty selection', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1', 's2'])

      escape.run()

      expect(countUndoSteps(store)).toBe(1)
      expect(peekUndo(store).selection).toEqual(['s1', 's2'])
    })

    it('Cmd+Z after Escape restores previous selection', () => {
      const { store, escape } = setup()
      seedSelection(store, ['s1', 's2'])

      escape.run()
      expect(store.get(selectedIdsAtom)).toEqual([])

      store.set(undoCommand)
      expect(store.get(selectedIdsAtom)).toEqual(['s1', 's2'])
    })

    it('does not push a history entry when selection is already empty', () => {
      const { store, escape } = setup()

      escape.run()

      expect(countUndoSteps(store)).toBe(0)
    })
  })

  it('is a no-op when nothing is active', () => {
    const { store, escape } = setup()

    escape.run()

    expect(store.get(drawToolDraftAtom)).toBeNull()
    expect(store.get(resizeDraftAtom)).toBeNull()
    expect(store.get(marqueeDraftAtom)).toBeNull()
    expect(store.get(moveDraftAtom)).toBeNull()
    expect(store.get(activeToolAtom)).toBe('select')
    expect(store.get(selectedIdsAtom)).toEqual([])
  })
})
