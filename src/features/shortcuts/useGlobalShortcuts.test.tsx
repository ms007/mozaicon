import { renderHook } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { type PropsWithChildren } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { sendToolEvent } from '@/features/canvas/input/applyTransition'
import { rectTool } from '@/features/toolbar/tools/rect'
import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { activeIconAtom } from '@/store/atoms/project'
import { restoreSelectionAtom, selectedIdsAtom } from '@/store/atoms/selection'
import { drawDraftAtom, nudgeDraftAtom } from '@/test/gestureViews'
import { countUndoSteps } from '@/test/history'
import { down, dragStart } from '@/test/toolEvents'
import type { Icon, RectShape } from '@/types/shapes'

import { createCanvasBindings } from '../canvas/bindings'
import { createHistoryBindings } from '../history/bindings'
import { createToolbarBindings } from '../toolbar/bindings'
import type { ShortcutBinding } from './registry'
import { buildBindings } from './registry'
import { useGlobalShortcuts } from './useGlobalShortcuts'

const emptyDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [],
}

function makeRect(id: string): RectShape {
  return {
    type: 'rect',
    id,
    name: 'Rect',
    visible: true,
    locked: false,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    corners: DEFAULT_CORNERS,
  }
}

function makeStore(doc: Icon = emptyDoc) {
  const store = createStore()
  store.set(activeIconAtom, doc)
  return store
}

function fireKey(key: string, opts: Partial<KeyboardEventInit> & { target?: EventTarget } = {}) {
  const { target, ...init } = opts
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  if (target) {
    Object.defineProperty(event, 'target', { value: target })
  }
  window.dispatchEvent(event)
  return event
}

function fireKeyUp(key: string, init: Partial<KeyboardEventInit> = {}) {
  window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, ...init }))
}

function setup(opts?: { bindings?: ShortcutBinding[]; doc?: Icon }) {
  const store = makeStore(opts?.doc)
  const resolved =
    opts?.bindings ??
    buildBindings([
      ...createCanvasBindings(store),
      ...createToolbarBindings(store),
      ...createHistoryBindings(store),
    ])
  const wrapper = ({ children }: PropsWithChildren) => <Provider store={store}>{children}</Provider>
  const { unmount } = renderHook(
    () => {
      useGlobalShortcuts(resolved)
    },
    { wrapper },
  )
  return { store, unmount }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useGlobalShortcuts', () => {
  it('pressing R activates the rect tool but does not add a shape', () => {
    const { store } = setup()
    switchTool(store, 'select')

    fireKey('r')

    expect(store.get(activeToolAtom)).toBe('rect')
    expect(store.get(activeIconAtom).shapes).toHaveLength(0)
  })

  it('pressing R with Ctrl does not dispatch (browser reload)', () => {
    const { store } = setup()
    switchTool(store, 'select')

    fireKey('r', { ctrlKey: true })

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('pressing R with Meta does not dispatch', () => {
    const { store } = setup()
    switchTool(store, 'select')

    fireKey('r', { metaKey: true })

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('K-04: pressing V activates the Select tool', () => {
    const { store } = setup()
    switchTool(store, 'rect')

    fireKey('v')

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it.each([{ ctrlKey: true }, { metaKey: true }])('K-04: V with %o does nothing', (mods) => {
    const { store } = setup()
    switchTool(store, 'rect')

    fireKey('v', mods)

    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('does not dispatch single-key bindings when target is an editable element', () => {
    const { store } = setup()
    switchTool(store, 'select')

    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      fireKey('r', { target: input })
      expect(store.get(activeToolAtom)).toBe('select')
    } finally {
      input.remove()
    }
  })

  it('dispatches bypassEditable bindings when target is an editable element', () => {
    const handler = vi.fn()
    const bindings: ShortcutBinding[] = [
      {
        id: 'chord',
        key: 'e',
        modifiers: ['mod', 'shift'],
        label: 'Chord',
        hint: 'Ctrl+Shift+E',
        bypassEditable: true,
        run: handler,
      },
    ]
    setup({ bindings })

    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      fireKey('e', { ctrlKey: true, shiftKey: true, target: input })
      expect(handler).toHaveBeenCalledOnce()
    } finally {
      input.remove()
    }
  })

  it('suppresses modifier-chord bindings without bypassEditable in editable elements', () => {
    const handler = vi.fn()
    const bindings: ShortcutBinding[] = [
      {
        id: 'undo',
        key: 'z',
        modifiers: ['mod'],
        label: 'Undo',
        hint: 'Ctrl+Z',
        run: handler,
      },
    ]
    setup({ bindings })

    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      const event = fireKey('z', { ctrlKey: true, target: input })
      expect(handler).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
    } finally {
      input.remove()
    }
  })

  it('a suppressed non-bypass binding does not shadow a later bypassEditable one', () => {
    const first = vi.fn()
    const second = vi.fn()
    const bindings: ShortcutBinding[] = [
      {
        id: 'first',
        key: 'e',
        modifiers: ['mod', 'shift'],
        label: 'First',
        hint: 'Ctrl+Shift+E',
        run: first,
      },
      {
        id: 'second',
        key: 'e',
        modifiers: ['mod', 'shift'],
        label: 'Second',
        hint: 'Ctrl+Shift+E',
        bypassEditable: true,
        run: second,
      },
    ]
    setup({ bindings })

    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      fireKey('e', { ctrlKey: true, shiftKey: true, target: input })
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledOnce()
    } finally {
      input.remove()
    }
  })

  it('does not dispatch shift-only bindings from an editable element', () => {
    const handler = vi.fn()
    const bindings: ShortcutBinding[] = [
      {
        id: 'shift-only',
        key: 'x',
        modifiers: ['shift'],
        label: 'Shift only',
        hint: 'Shift+X',
        run: handler,
      },
    ]
    setup({ bindings })

    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      const event = fireKey('x', { shiftKey: true, target: input })
      expect(handler).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
    } finally {
      input.remove()
    }
  })

  it('does not dispatch on event.repeat', () => {
    const { store } = setup()
    switchTool(store, 'select')

    fireKey('r', { repeat: true })

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('calls preventDefault on a matched binding', () => {
    setup()
    const event = fireKey('r')
    expect(event.defaultPrevented).toBe(true)
  })

  it('does NOT call preventDefault on an unmatched key', () => {
    setup()
    const event = fireKey('x')
    expect(event.defaultPrevented).toBe(false)
  })

  it('does NOT call preventDefault on Ctrl+R', () => {
    setup()
    const event = fireKey('r', { ctrlKey: true })
    expect(event.defaultPrevented).toBe(false)
  })

  it('removes the keydown listener on unmount', () => {
    const { store, unmount } = setup()
    switchTool(store, 'select')
    unmount()

    fireKey('r')

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('dispatches first-match-wins when multiple bindings share a prefix', () => {
    const first = vi.fn()
    const second = vi.fn()
    const bindings: ShortcutBinding[] = [
      { id: 'first', key: 'x', label: 'First', hint: 'X', run: first },
      { id: 'second', key: 'y', label: 'Second', hint: 'Y', run: second },
    ]
    setup({ bindings })

    fireKey('x')
    expect(first).toHaveBeenCalledOnce()
    expect(second).not.toHaveBeenCalled()
  })

  it('pressing Escape clears the active tool', () => {
    const { store } = setup()
    switchTool(store, 'rect')

    fireKey('Escape')

    expect(store.get(activeToolAtom)).toBe('select')
  })

  it('pressing Escape mid-drag cancels the draw without clearing the tool', () => {
    const { store } = setup()
    switchTool(store, 'rect')
    sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })
    sendToolEvent(store, rectTool, dragStart([1, 1], [8, 8]), { oneShot: true })
    expect(store.get(drawDraftAtom)).not.toBeNull()

    fireKey('Escape')

    expect(store.get(drawDraftAtom)).toBeNull()
    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('pressing R after Escape re-activates the rect tool', () => {
    const { store } = setup()
    switchTool(store, 'rect')

    fireKey('Escape')
    expect(store.get(activeToolAtom)).toBe('select')

    fireKey('r')
    expect(store.get(activeToolAtom)).toBe('rect')
  })

  describe('Delete / Backspace', () => {
    it('pressing Delete removes all selected shapes', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a'), makeRect('b')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a', 'b'])

      fireKey('Delete')

      expect(store.get(activeIconAtom).shapes).toHaveLength(0)
      expect(store.get(selectedIdsAtom)).toEqual([])
    })

    it('pressing Backspace removes all selected shapes', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a'])

      fireKey('Backspace')

      expect(store.get(activeIconAtom).shapes).toHaveLength(0)
      expect(store.get(selectedIdsAtom)).toEqual([])
    })

    it('is a no-op with empty selection — no history entry', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a')] }
      const { store } = setup({ doc })

      fireKey('Delete')

      expect(store.get(activeIconAtom).shapes).toHaveLength(1)
      expect(countUndoSteps(store)).toBe(0)
    })

    it('deletion is undoable and restores prior selection', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a'])

      fireKey('Delete')
      expect(store.get(activeIconAtom).shapes).toHaveLength(0)

      fireKey('z', { ctrlKey: true })

      expect(store.get(activeIconAtom).shapes).toHaveLength(1)
      expect(store.get(selectedIdsAtom)).toEqual(['a'])
    })

    it('does not fire while an input is focused', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a'])

      const input = document.createElement('input')
      document.body.appendChild(input)
      try {
        fireKey('Backspace', { target: input })
        expect(store.get(activeIconAtom).shapes).toHaveLength(1)
      } finally {
        input.remove()
      }
    })

    it('deleting a subset leaves remaining shapes intact', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a'), makeRect('b'), makeRect('c')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a', 'c'])

      fireKey('Delete')

      const shapes = store.get(activeIconAtom).shapes
      expect(shapes).toHaveLength(1)
      expect(shapes[0].id).toBe('b')
    })

    it('pushes exactly one history entry per deletion', () => {
      const doc = { ...emptyDoc, shapes: [makeRect('a'), makeRect('b')] }
      const { store } = setup({ doc })
      store.set(restoreSelectionAtom, ['a', 'b'])

      fireKey('Delete')

      expect(countUndoSteps(store)).toBe(1)
    })
  })
})

describe('the keyboard router', () => {
  const doc = { ...emptyDoc, shapes: [makeRect('a')] }

  function setupWithSelection() {
    const result = setup({ doc })
    result.store.set(restoreSelectionAtom, ['a'])
    return result
  }

  it('K-06: an arrow key goes to the active tool, which starts a nudge', () => {
    const { store } = setupWithSelection()

    const event = fireKey('ArrowRight')

    expect(event.defaultPrevented).toBe(true)
    expect(store.get(nudgeDraftAtom)).toEqual({ ids: ['a'], dx: 1, dy: 0 })
  })

  it('K-07: the key up reaches the busy tool, which commits the nudge', () => {
    const { store } = setupWithSelection()

    fireKey('ArrowRight')
    fireKeyUp('ArrowRight')

    expect(store.get(nudgeDraftAtom)).toBeNull()
    expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 1, y: 0 })
    expect(countUndoSteps(store)).toBe(1)
  })

  it('G-08: auto-repeat skips the repeat filter when the tool captures the key', () => {
    const { store } = setupWithSelection()

    fireKey('ArrowRight')
    fireKey('ArrowRight', { repeat: true })

    expect(store.get(nudgeDraftAtom)).toMatchObject({ dx: 2 })
  })

  it('K-09: an arrow key from an editable target never reaches the tool', () => {
    const { store } = setupWithSelection()
    const input = document.createElement('input')
    document.body.appendChild(input)
    try {
      const event = fireKey('ArrowRight', { target: input })

      expect(event.defaultPrevented).toBe(false)
      expect(store.get(nudgeDraftAtom)).toBeNull()
    } finally {
      input.remove()
    }
  })

  it.each([
    ['radio', 'ArrowRight', {}],
    ['radio', 'ArrowLeft', { shiftKey: true }],
    ['slider', 'ArrowUp', {}],
    ['slider', 'Home', {}],
  ])('a %s keeps %s from the tool and the bindings', (role, key, init) => {
    const { store } = setupWithSelection()
    const control = document.createElement('button')
    control.setAttribute('role', role)

    const event = fireKey(key, { target: control, ...init })

    expect(event.defaultPrevented).toBe(false)
    expect(store.get(nudgeDraftAtom)).toBeNull()
  })

  it.each(['radio', 'slider'])('a %s leaves other keys to the bindings', (role) => {
    const { store } = setupWithSelection()
    const control = document.createElement('button')
    control.setAttribute('role', role)

    fireKey('r', { target: control })

    expect(store.get(activeToolAtom)).toBe('rect')
  })

  it('a key the tool captures never reaches a binding', () => {
    const run = vi.fn()
    const { store } = setup({
      doc,
      bindings: [{ id: 'test.arrow', key: 'ArrowRight', label: 'Arrow', hint: '→', run }],
    })
    store.set(restoreSelectionAtom, ['a'])

    fireKey('ArrowRight')

    expect(run).not.toHaveBeenCalled()
  })

  it('a key the tool captures but leaves idle falls through to the bindings', () => {
    const run = vi.fn()
    setup({
      doc,
      bindings: [{ id: 'test.arrow', key: 'ArrowRight', label: 'Arrow', hint: '→', run }],
    })

    fireKey('ArrowRight')

    expect(run).toHaveBeenCalledOnce()
  })

  it('K-01: one Escape while nudging cancels the nudge and nothing else', () => {
    const { store } = setupWithSelection()

    fireKey('ArrowRight')
    fireKey('Escape')
    fireKeyUp('ArrowRight')

    expect(store.get(nudgeDraftAtom)).toBeNull()
    expect(store.get(selectedIdsAtom)).toEqual(['a'])
    expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 0, y: 0 })
  })

  it('K-11: an arrow key during a press below the threshold does nothing', () => {
    const { store } = setupWithSelection()
    switchTool(store, 'rect')
    sendToolEvent(store, rectTool, down([1, 1]), { oneShot: true })

    const event = fireKey('ArrowRight')

    expect(event.defaultPrevented).toBe(false)
    expect(store.get(nudgeDraftAtom)).toBeNull()
  })

  it('K-13: a tool hotkey while nudging cancels the nudge, then switches', () => {
    const { store } = setupWithSelection()

    fireKey('ArrowRight')
    fireKey('r')
    fireKeyUp('ArrowRight')

    expect(store.get(activeToolAtom)).toBe('rect')
    expect(store.get(nudgeDraftAtom)).toBeNull()
    expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 0, y: 0 })
  })

  it('removes the keyup listener on unmount', () => {
    const { store, unmount } = setupWithSelection()
    fireKey('ArrowRight')
    unmount()

    fireKeyUp('ArrowRight')

    expect(store.get(nudgeDraftAtom)).not.toBeNull()
  })
})
