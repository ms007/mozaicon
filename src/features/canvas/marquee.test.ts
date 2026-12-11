import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { selectTool } from '@/features/toolbar/tools/select'
import { isGestureActiveAtom } from '@/store/atoms/gesture'
import { type MarqueeDraft, marqueeDraftAtom } from '@/store/atoms/marquee-draft'
import { activeIconAtom } from '@/store/atoms/project'
import { displayedSelectionBboxAtom } from '@/store/atoms/resize-draft'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { undoCommand } from '@/store/commands/historyCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeMarqueeDraft, seedMarquee } from '@/test/fixtures/marquee'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { countUndoSteps, peekUndo } from '@/test/history'
import { seedSelection } from '@/test/seedSelection'
import { cancel, down, dragStart, drive, up } from '@/test/toolEvents'

const testDoc = makeIcon([
  makeRect({ id: 'a', x: 0, y: 0, width: 5, height: 5 }),
  makeRect({ id: 'b', x: 10, y: 10, width: 5, height: 5 }),
  makeRect({ id: 'c', x: 20, y: 20, width: 5, height: 5 }),
])

function makeStore() {
  const store = createStore()
  store.set(activeIconAtom, testDoc)
  return store
}

function armMarquee(
  store: ReturnType<typeof createStore>,
  overrides: Partial<MarqueeDraft> = {},
): MarqueeDraft {
  const draft = makeMarqueeDraft({ startScreen: { x: 100, y: 100 }, ...overrides })
  seedMarquee(store, draft)
  return draft
}

// Points are viewBox units; the tool helpers put screen at 10× the point.
function selectDrag(store: ReturnType<typeof createStore>, to: [number, number], shift = false) {
  const tool = drive(selectTool, store)
  const mods = { shift }
  tool.send(down([0, 0], { mods }))
  tool.send(dragStart([0, 0], to, { mods }))
  return tool
}

describe('marquee integration: the Select tool through the store', () => {
  it('a drag commits exactly one history entry with the hit selection', () => {
    const store = makeStore()
    const tool = selectDrag(store, [12, 12])

    tool.send(up([12, 12], { wasDrag: true }))

    expect(countUndoSteps(store)).toBe(1)
    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])
    expect(store.get(marqueeDraftAtom)).toBeNull()
  })

  it('a click without Shift clears the selection as one entry', () => {
    const store = makeStore()
    seedSelection(store, ['a', 'b'])
    const tool = drive(selectTool, store)

    tool.send(down([40, 40]))
    tool.send(up([40, 40]))

    expect(store.get(selectedIdsAtom)).toEqual([])
    expect(countUndoSteps(store)).toBe(1)
    expect(peekUndo(store).selection).toEqual(['a', 'b'])
  })

  it('a click with Shift commits nothing', () => {
    const store = makeStore()
    seedSelection(store, ['a'])
    const tool = drive(selectTool, store)

    tool.send(down([40, 40], { mods: { shift: true } }))
    tool.send(up([40, 40], { mods: { shift: true } }))

    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(countUndoSteps(store)).toBe(0)
  })

  it('a Shift drag commits the symmetric difference', () => {
    const store = makeStore()
    seedSelection(store, ['a', 'c'])
    const tool = selectDrag(store, [12, 12], true)

    tool.send(up([12, 12], { wasDrag: true }))

    expect(store.get(selectedIdsAtom)).toEqual(['b', 'c'])
  })

  it.each(['escape', 'pointercancel', 'blur', 'deactivate'] as const)(
    'cancel (%s) mid-drag clears the draft and leaves selection and undo stack untouched',
    (reason) => {
      const store = makeStore()
      seedSelection(store, ['a'])
      const tool = selectDrag(store, [12, 12])

      tool.send(cancel(reason))

      expect(store.get(marqueeDraftAtom)).toBe(null)
      expect(store.get(selectedIdsAtom)).toEqual(['a'])
      expect(countUndoSteps(store)).toBe(0)
    },
  )

  it('command dispatch during a marquee applies (marquee does not freeze commands)', () => {
    const store = makeStore()
    selectDrag(store, [12, 12])

    store.set(selectShapesCommand, ['c'])

    expect(store.get(selectedIdsAtom)).toEqual(['c'])
    expect(countUndoSteps(store)).toBe(1)
  })
})

describe('marquee: isGestureActiveAtom', () => {
  it('does not block commands while the marquee draft is live (selection gesture)', () => {
    const store = createStore()
    armMarquee(store)
    expect(store.get(marqueeDraftAtom)).not.toBeNull()
    expect(store.get(isGestureActiveAtom)).toBe(false)
  })
})

describe('marquee: displayedSelectionBboxAtom', () => {
  it('shows the live hit bbox during a non-additive marquee', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])
    armMarquee(store, { startViewBox: { x: 9, y: 9 }, current: { x: 16, y: 16 } })

    expect(store.get(displayedSelectionBboxAtom)).toEqual({
      x: 10,
      y: 10,
      width: 5,
      height: 5,
    })
  })

  it('falls back to the pre-drag bbox when the non-additive marquee has no hits', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])
    armMarquee(store, { startViewBox: { x: 100, y: 100 }, current: { x: 101, y: 101 } })

    expect(store.get(displayedSelectionBboxAtom)).toEqual({
      x: 0,
      y: 0,
      width: 5,
      height: 5,
    })
  })

  it('returns null when a non-additive marquee has no hits and no pre-selection', () => {
    const store = makeStore()
    armMarquee(store, { startViewBox: { x: 100, y: 100 }, current: { x: 101, y: 101 } })
    expect(store.get(displayedSelectionBboxAtom)).toBe(null)
  })

  it('returns live preview bbox during additive marquee', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a', 'c'])

    armMarquee(store, {
      startViewBox: { x: 0, y: 0 },
      current: { x: 12, y: 12 },
      additive: true,
      baseSelection: ['a', 'c'],
    })

    expect(store.get(displayedSelectionBboxAtom)).toEqual({
      x: 10,
      y: 10,
      width: 15,
      height: 15,
    })
  })

  it('updates preview bbox as marquee area changes', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['a'])

    armMarquee(store, {
      startViewBox: { x: 9, y: 9 },
      current: { x: 16, y: 16 },
      additive: true,
      baseSelection: ['a'],
    })

    expect(store.get(displayedSelectionBboxAtom)).toEqual({
      x: 0,
      y: 0,
      width: 15,
      height: 15,
    })

    armMarquee(store, {
      startViewBox: { x: 0, y: 0 },
      current: { x: 16, y: 16 },
      additive: true,
      baseSelection: ['a'],
    })

    expect(store.get(displayedSelectionBboxAtom)).toEqual({
      x: 10,
      y: 10,
      width: 5,
      height: 5,
    })
  })
})

describe('marquee: undo after commit restores prior selection', () => {
  it('single undo after marquee commit restores the prior selection', () => {
    const store = makeStore()
    store.set(selectShapesCommand, ['c'])

    selectDrag(store, [12, 12]).send(up([12, 12], { wasDrag: true }))

    expect(store.get(selectedIdsAtom)).toEqual(['a', 'b'])

    store.set(undoCommand)
    expect(store.get(selectedIdsAtom)).toEqual(['c'])
  })
})
