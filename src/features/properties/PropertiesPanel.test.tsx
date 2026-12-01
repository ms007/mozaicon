import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { paintPreviewDraftAtom } from '@/store/atoms/gestures/paintPreview'
import { canRedoAtom, canUndoAtom, undoStackAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { displayedSelectionBboxAtom } from '@/store/atoms/resize-draft'
import { redoCommand, undoCommand } from '@/store/commands/historyCommands'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { renderWithStore, type TestStore } from '@/test/renderWithStore'
import type { Icon } from '@/types/shapes'

import { PropertiesPanel } from './PropertiesPanel'

const testDoc: Icon = {
  id: 'doc-test',
  name: 'Test',
  viewBox: [0, 0, 24, 24],
  shapes: [
    {
      id: 'r1',
      name: 'Rect 1',
      visible: true,
      locked: false,
      type: 'rect',
      x: 2,
      y: 3,
      width: 10,
      height: 8,
      corners: DEFAULT_CORNERS,
    },
    {
      id: 'r2',
      name: 'Rect 2',
      visible: true,
      locked: false,
      type: 'rect',
      x: 2,
      y: 5,
      width: 10,
      height: 12,
      corners: DEFAULT_CORNERS,
    },
    {
      id: 'r3',
      name: 'Rect 3',
      visible: true,
      locked: false,
      type: 'rect',
      x: 7,
      y: 9,
      width: 4,
      height: 4,
      corners: DEFAULT_CORNERS,
    },
  ],
}

function renderPanel(doc: Icon = testDoc, selectedIds: string[] = []) {
  return renderWithStore(<PropertiesPanel />, (store) => {
    store.set(activeIconAtom, doc)
    if (selectedIds.length > 0) {
      store.set(selectShapesCommand, selectedIds)
    }
  })
}

function field(label: string) {
  return screen.getByRole('textbox', { name: label })
}

function undo(store: TestStore) {
  act(() => {
    store.set(undoCommand)
  })
}

function redo(store: TestStore) {
  act(() => {
    store.set(redoCommand)
  })
}

describe('PropertiesPanel', () => {
  it('renders the Properties sidebar', () => {
    renderPanel()
    expect(screen.getByRole('complementary', { name: 'Properties' })).toBeInTheDocument()
  })

  it('shows Position and Layout section headers', () => {
    renderPanel()
    expect(screen.getByText('Position')).toBeInTheDocument()
    expect(screen.getByText('Layout')).toBeInTheDocument()
  })

  describe('empty selection', () => {
    it('shows disabled geometry fields with empty values (no appearance section)', () => {
      renderPanel()
      const fields = screen.getAllByRole('textbox')
      expect(fields).toHaveLength(4)
      for (const f of fields) {
        expect(f).toHaveValue('')
        expect(f).toBeDisabled()
      }
    })

    it('disables all field containers', () => {
      renderPanel()
      const containers = document.querySelectorAll('[data-slot="geometry-field"]')
      for (const c of containers) {
        expect(c).toHaveClass('opacity-50')
      }
    })
  })

  describe('single selection', () => {
    it('shows the selected shape x, y, width, height values', () => {
      renderPanel(testDoc, ['r1'])
      expect(field('X')).toHaveValue('2')
      expect(field('Y')).toHaveValue('3')
      expect(field('W')).toHaveValue('10')
      expect(field('H')).toHaveValue('8')
    })

    it('displays zero values as "0" not empty', () => {
      const zeroDoc: Icon = {
        id: 'doc-zero',
        name: 'Zero',
        viewBox: [0, 0, 24, 24],
        shapes: [
          {
            id: 'z1',
            name: 'Zero Rect',
            visible: true,
            locked: false,
            type: 'rect',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            corners: DEFAULT_CORNERS,
          },
        ],
      }
      renderPanel(zeroDoc, ['z1'])
      expect(field('X')).toHaveValue('0')
      expect(field('Y')).toHaveValue('0')
      expect(field('W')).toHaveValue('0')
      expect(field('H')).toHaveValue('0')
    })

    it('shows values faithfully without rounding', () => {
      const preciseDoc: Icon = {
        id: 'doc-precise',
        name: 'Precise',
        viewBox: [0, 0, 24, 24],
        shapes: [
          {
            id: 'p1',
            name: 'Precise Rect',
            visible: true,
            locked: false,
            type: 'rect',
            x: 1.123456789,
            y: 0.000001,
            width: 3.14159,
            height: 2.71828,
            corners: DEFAULT_CORNERS,
          },
        ],
      }
      renderPanel(preciseDoc, ['p1'])
      expect(field('X')).toHaveValue('1.123456789')
      expect(field('Y')).toHaveValue('0.000001')
      expect(field('W')).toHaveValue('3.14159')
      expect(field('H')).toHaveValue('2.71828')
    })
  })

  describe('multi-selection', () => {
    it('shows shared value when all selected shapes agree on a field', () => {
      renderPanel(testDoc, ['r1', 'r2'])
      expect(field('X')).toHaveValue('2')
      expect(field('W')).toHaveValue('10')
    })

    it('shows "Mixed" placeholder when selected shapes disagree on a field', () => {
      renderPanel(testDoc, ['r1', 'r2'])
      expect(field('Y')).toHaveValue('')
      expect(field('Y')).toHaveAttribute('placeholder', 'Mixed')
      expect(field('H')).toHaveValue('')
      expect(field('H')).toHaveAttribute('placeholder', 'Mixed')
    })

    it('shows all "Mixed" when no fields agree across three shapes', () => {
      renderPanel(testDoc, ['r1', 'r2', 'r3'])
      for (const label of ['X', 'Y', 'W', 'H']) {
        expect(field(label)).toHaveValue('')
        expect(field(label)).toHaveAttribute('placeholder', 'Mixed')
      }
    })
  })

  it('panel remains visible and does not jump between empty and single selection', () => {
    const { store } = renderPanel(testDoc)
    const panel = screen.getByRole('complementary', { name: 'Properties' })
    expect(panel).toBeInTheDocument()

    act(() => {
      store.set(selectShapesCommand, ['r1'])
    })
    expect(panel).toBeInTheDocument()
    expect(field('X')).toHaveValue('2')
  })

  describe('commit editing', () => {
    it('sets property on Enter', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '100')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ x: 100 })
    })

    it('sets property on blur', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Y'))
      await userEvent.type(field('Y'), '50')
      await userEvent.tab()

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ y: 50 })
    })

    it('does not alter the shape while typing (before commit)', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom).shapes[0]

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '99')

      expect(store.get(activeIconAtom).shapes[0]).toBe(before)
    })

    it('unifies a mixed field across all selected shapes on commit', async () => {
      const { store } = renderPanel(testDoc, ['r1', 'r2'])

      await userEvent.type(field('Y'), '20')
      await userEvent.keyboard('{Enter}')

      const shapes = store.get(activeIconAtom).shapes
      expect(shapes[0]).toMatchObject({ id: 'r1', y: 20 })
      expect(shapes[1]).toMatchObject({ id: 'r2', y: 20 })
    })

    it('sets a shared field on all selected shapes on commit', async () => {
      const { store } = renderPanel(testDoc, ['r1', 'r2'])

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '15')
      await userEvent.keyboard('{Enter}')

      const shapes = store.get(activeIconAtom).shapes
      expect(shapes[0]).toMatchObject({ id: 'r1', x: 15 })
      expect(shapes[1]).toMatchObject({ id: 'r2', x: 15 })
    })

    it('clamps width to non-negative on commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('W'))
      await userEvent.type(field('W'), '-5')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ width: 0 })
      expect(field('W')).toHaveValue('0')
    })

    it('clamps height to non-negative on commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('H'))
      await userEvent.type(field('H'), '-10')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ height: 0 })
    })

    it('accepts negative X values', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '-3')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ x: -3 })
    })

    it('accepts negative Y values', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Y'))
      await userEvent.type(field('Y'), '-7')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape).toMatchObject({ y: -7 })
    })

    it('produces exactly one undo step per commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '50')
      await userEvent.keyboard('{Enter}')

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('reverts on Escape without committing', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom).shapes[0]

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '999')
      await userEvent.keyboard('{Escape}')

      expect(field('X')).toHaveValue('2')
      expect(store.get(activeIconAtom).shapes[0]).toBe(before)
    })

    it('reverts on empty input commit (cleared field)', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom).shapes[0]

      await userEvent.clear(field('X'))
      await userEvent.keyboard('{Enter}')

      expect(field('X')).toHaveValue('2')
      expect(store.get(activeIconAtom).shapes[0]).toBe(before)
    })

    it('does not double-commit when Enter is followed by blur', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '50')
      await userEvent.keyboard('{Enter}')
      await userEvent.tab()

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 50 })
    })

    it('reverts to value on invalid input commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom).shapes[0]

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), 'abc')
      await userEvent.keyboard('{Enter}')

      expect(field('X')).toHaveValue('2')
      expect(store.get(activeIconAtom).shapes[0]).toBe(before)
    })

    it('is undoable via the undo command', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '50')
      await userEvent.keyboard('{Enter}')

      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 50 })
      expect(store.get(canUndoAtom)).toBe(true)

      act(() => {
        store.set(undoCommand)
      })

      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 2 })
    })

    it('shows the stored value after Enter while the field keeps focus', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('W'))
      await userEvent.type(field('W'), '10.126')
      await userEvent.keyboard('{Enter}')

      expect(field('W')).toHaveFocus()
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ width: 10.13 })
      expect(field('W')).toHaveValue('10.13')
    })

    it('restores the anchor with the value after an invalid entry', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), 'abc')
      await userEvent.keyboard('{Enter}')
      expect(field('X')).toHaveValue('2')

      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '2')
      await userEvent.keyboard('{Enter}')

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('shows the next selection after the focused field was disabled by an empty selection', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.click(field('H'))
      act(() => {
        store.set(selectShapesCommand, [])
      })
      act(() => {
        store.set(selectShapesCommand, ['r2'])
      })

      expect(field('H')).toHaveValue('12')
    })
  })

  describe('Step Runs in the geometry fields', () => {
    function shape(store: TestStore, index = 0) {
      return store.get(activeIconAtom).shapes[index]
    }

    it('writes the document at every step of a held key', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>1}')
      expect(shape(store)).toMatchObject({ width: 11 })
      expect(field('W')).toHaveValue('11')

      await user.keyboard('{ArrowUp>2}')
      expect(shape(store)).toMatchObject({ width: 13 })
      expect(field('W')).toHaveValue('13')
    })

    it('makes a held run one undo step', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>5}{/ArrowUp}')

      expect(shape(store)).toMatchObject({ width: 15 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(shape(store)).toMatchObject({ width: 10 })
    })

    it('makes separate presses separate undo steps', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      await user.click(field('W'))

      await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
      expect(shape(store)).toMatchObject({ width: 13 })

      undo(store)
      expect(shape(store)).toMatchObject({ width: 12 })
      undo(store)
      expect(shape(store)).toMatchObject({ width: 11 })
    })

    it('keeps ArrowUp to ArrowDown without release as one run', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>3}{ArrowDown>1}{/ArrowUp}{/ArrowDown}')

      expect(shape(store)).toMatchObject({ width: 12 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(shape(store)).toMatchObject({ width: 10 })
    })

    it('restores the start on Escape while held, and a fresh press starts a new run', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>3}{Escape}')
      expect(shape(store)).toMatchObject({ width: 10 })
      expect(field('W')).toHaveValue('10')

      await user.keyboard('{/ArrowUp}')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)

      await user.keyboard('{ArrowUp}')
      expect(shape(store)).toMatchObject({ width: 11 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(shape(store)).toMatchObject({ width: 10 })
    })

    it('commits the run on blur while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>2}')
      await user.tab()
      await user.keyboard('{/ArrowUp}')

      expect(shape(store)).toMatchObject({ width: 12 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(shape(store)).toMatchObject({ width: 10 })
    })

    it('leaves no undo step for a net-zero run', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom)
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowUp>2}{ArrowDown>2}{/ArrowUp}{/ArrowDown}')

      expect(store.get(activeIconAtom)).toBe(before)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('leaves no undo step for a step at a clamp', async () => {
      const user = userEvent.setup()
      const zeroDoc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], width: 0 }],
      }
      const { store } = renderPanel(zeroDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('W'))

      await user.keyboard('{ArrowDown}')

      expect(field('W')).toHaveValue('0')
      expect(shape(store)).toMatchObject({ width: 0 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('steps on from a typed value, and one undo returns to the value before typing', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await user.clear(field('W'))
      await user.type(field('W'), '30')
      await user.keyboard('{ArrowUp}')
      await user.tab()

      expect(shape(store)).toMatchObject({ width: 31 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(shape(store)).toMatchObject({ width: 10 })
    })

    it('keeps redo after a reverted run and clears it after a committed one', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1'])
      await user.click(field('W'))
      await user.keyboard('{ArrowUp}')
      undo(store)
      expect(store.get(canRedoAtom)).toBe(true)

      await user.keyboard('{ArrowUp>3}{Escape}{/ArrowUp}')
      expect(store.get(canRedoAtom)).toBe(true)
      redo(store)
      expect(shape(store)).toMatchObject({ width: 11 })

      undo(store)
      await user.keyboard('{ArrowUp>2}{/ArrowUp}')
      expect(store.get(canRedoAtom)).toBe(false)
    })

    it('shows the quantized document value during a run', async () => {
      const user = userEvent.setup()
      const rawDoc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], x: 2.004 }],
      }
      const { store } = renderPanel(rawDoc, ['r1'])
      await user.click(field('X'))

      await user.keyboard('{ArrowUp>1}')

      expect(shape(store)).toMatchObject({ x: 3 })
      expect(field('X')).toHaveValue('3')
    })

    it('ignores hidden shapes in the selection bbox during a step', async () => {
      const user = userEvent.setup()
      const withHidden: Icon = {
        ...testDoc,
        shapes: [
          testDoc.shapes[0],
          { ...testDoc.shapes[1], id: 'h1', x: 2, y: 3, width: 40, height: 40, visible: false },
        ],
      }
      const { store } = renderPanel(withHidden, ['r1', 'h1'])
      await user.click(field('X'))

      await user.keyboard('{ArrowUp>1}')

      expect(store.get(displayedSelectionBboxAtom)).toEqual({ x: 3, y: 3, width: 10, height: 8 })
    })

    it('uses Shift+Arrow for coarse stepping (×10)', async () => {
      renderPanel(testDoc, ['r1'])
      await userEvent.click(field('X'))
      await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')

      expect(field('X')).toHaveValue('12')
    })

    it('uses Alt+Arrow for fine stepping (×0.1)', async () => {
      renderPanel(testDoc, ['r1'])
      await userEvent.click(field('X'))
      await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}')

      expect(field('X')).toHaveValue('2.1')
    })

    it('is a no-op on a mixed field', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(testDoc, ['r1', 'r2'])
      const before = store.get(activeIconAtom)
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Y'))

      await user.keyboard('{ArrowUp>3}{/ArrowUp}')

      expect(field('Y')).toHaveValue('')
      expect(field('Y')).toHaveAttribute('placeholder', 'Mixed')
      expect(store.get(activeIconAtom)).toBe(before)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('typed values do not change the document before commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom)
      await userEvent.clear(field('X'))
      await userEvent.type(field('X'), '99')

      expect(store.get(activeIconAtom)).toBe(before)
    })

    it('applies stepping to all selected shapes (multi-selection)', async () => {
      const { store } = renderPanel(testDoc, ['r1', 'r2'])
      await userEvent.click(field('X'))
      await userEvent.keyboard('{ArrowUp}')

      expect(shape(store, 0)).toMatchObject({ id: 'r1', x: 3 })
      expect(shape(store, 1)).toMatchObject({ id: 'r2', x: 3 })
    })
  })

  describe('stroke width field', () => {
    const strokedDoc: Icon = {
      ...testDoc,
      shapes: testDoc.shapes.map((shape, i) => ({
        ...shape,
        stroke: '#000',
        strokeWidth: i === 1 ? 3 : 2,
      })),
    }

    it('commits on Enter in one undo step and shows the stored value while focused', async () => {
      const { store } = renderPanel(strokedDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Stroke width'))
      await userEvent.type(field('Stroke width'), '4.50')
      await userEvent.keyboard('{Enter}')

      expect(field('Stroke width')).toHaveFocus()
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 4.5 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      expect(field('Stroke width')).toHaveValue('4.5')
    })

    it('restores the document value and anchor after an invalid entry', async () => {
      const { store } = renderPanel(strokedDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Stroke width'))
      await userEvent.type(field('Stroke width'), 'abc')
      await userEvent.keyboard('{Enter}')
      expect(field('Stroke width')).toHaveValue('2')

      await userEvent.clear(field('Stroke width'))
      await userEvent.type(field('Stroke width'), '2')
      await userEvent.keyboard('{Enter}')

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('restores the document value after an empty entry', async () => {
      const { store } = renderPanel(strokedDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Stroke width'))
      await userEvent.tab()

      expect(field('Stroke width')).toHaveValue('2')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('writes each step of a held key and makes the run one undo step', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(strokedDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Stroke width'))

      await user.keyboard('{ArrowUp>2}')
      expect(field('Stroke width')).toHaveValue('4')
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 4 })

      await user.keyboard('{/ArrowUp}')
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 4 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)

      undo(store)
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 2 })
    })

    it('commits the run on blur while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(strokedDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Stroke width'))

      await user.keyboard('{ArrowUp>1}')
      await user.tab()
      await user.keyboard('{/ArrowUp}')

      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 3 })
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('restores the start on Escape while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(strokedDoc, ['r1'])
      const before = store.get(activeIconAtom)
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Stroke width'))

      await user.keyboard('{ArrowUp>3}{Escape}{/ArrowUp}')

      expect(field('Stroke width')).toHaveValue('2')
      expect(store.get(activeIconAtom)).toBe(before)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('never writes a paint preview draft', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(strokedDoc, ['r1'])
      await user.click(field('Stroke width'))

      await user.keyboard('{ArrowUp>2}')

      expect(store.get(paintPreviewDraftAtom)).toBeNull()
    })

    it('stops at 0 when stepping down', async () => {
      const { store } = renderPanel(strokedDoc, ['r1'])

      await userEvent.click(field('Stroke width'))
      await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')
      expect(field('Stroke width')).toHaveValue('0')

      await userEvent.keyboard('{Enter}')
      expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ strokeWidth: 0 })
    })

    it('shows Mixed when the selection disagrees and ignores arrow keys', async () => {
      const { store } = renderPanel(strokedDoc, ['r1', 'r2'])
      const stackBefore = store.get(undoStackAtom).length

      expect(field('Stroke width')).toHaveValue('')
      expect(field('Stroke width')).toHaveAttribute('placeholder', 'Mixed')

      await userEvent.click(field('Stroke width'))
      await userEvent.keyboard('{ArrowUp}')

      expect(field('Stroke width')).toHaveValue('')
      expect(store.get(paintPreviewDraftAtom)).toBeNull()

      await userEvent.tab()
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('sets every selected shape when a number is typed into Mixed', async () => {
      const { store } = renderPanel(strokedDoc, ['r1', 'r2'])

      await userEvent.type(field('Stroke width'), '5{Enter}')

      const shapes = store.get(activeIconAtom).shapes
      expect(shapes[0]).toMatchObject({ strokeWidth: 5 })
      expect(shapes[1]).toMatchObject({ strokeWidth: 5 })
      expect(field('Stroke width')).toHaveValue('5')
    })
  })

  describe('Corners section', () => {
    it('renders when the selection contains a rect', () => {
      renderPanel(testDoc, ['r1'])
      expect(screen.getByText('Corners')).toBeInTheDocument()
      expect(field('Corner Radius')).toBeInTheDocument()
    })

    it('is hidden when nothing is selected', () => {
      renderPanel()
      expect(screen.queryByText('Corners')).not.toBeInTheDocument()
    })

    it('shows 5 textboxes with a rect selected (4 geometry + 1 radius)', () => {
      renderPanel(testDoc, ['r1'])
      const fields = screen.getAllByRole('textbox')
      expect(fields).toHaveLength(5)
    })

    it('shows uniform radius value of 0 for a rect with no corner radius', () => {
      renderPanel(testDoc, ['r1'])
      expect(field('Corner Radius')).toHaveValue('0')
    })

    it('shows the rx value for a rect with uniform radius', () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [4, 4, 4, 4] } }],
      }
      renderPanel(doc, ['r1'])
      expect(field('Corner Radius')).toHaveValue('4')
    })

    it('typing a value into the uniform field sets all corners as a single undo step', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '3')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape.corners.radii).toEqual([3, 3, 3, 3])
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('sets uniform radius on all selected rects', async () => {
      const { store } = renderPanel(testDoc, ['r1', 'r2'])

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '3')
      await userEvent.keyboard('{Enter}')

      const shapes = store.get(activeIconAtom).shapes
      expect(shapes[0].id).toBe('r1')
      expect(shapes[0].corners.radii).toEqual([3, 3, 3, 3])
      expect(shapes[1].id).toBe('r2')
      expect(shapes[1].corners.radii).toEqual([3, 3, 3, 3])
    })

    it('shows "Mixed" when corners differ within a rect', () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [1, 2, 3, 4] } }],
      }
      renderPanel(doc, ['r1'])
      expect(field('Corner Radius')).toHaveValue('')
      expect(field('Corner Radius')).toHaveAttribute('placeholder', 'Mixed')
    })

    it('shows "Mixed" when selected rects have different radii', () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [
          { ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [2, 2, 2, 2] } },
          { ...testDoc.shapes[1], corners: { ...DEFAULT_CORNERS, radii: [5, 5, 5, 5] } },
          testDoc.shapes[2],
        ],
      }
      renderPanel(doc, ['r1', 'r2'])
      expect(field('Corner Radius')).toHaveValue('')
      expect(field('Corner Radius')).toHaveAttribute('placeholder', 'Mixed')
    })

    it('typing into a Mixed uniform field sets all four corners', async () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [1, 2, 3, 4] } }],
      }
      const { store } = renderPanel(doc, ['r1'])

      await userEvent.type(field('Corner Radius'), '4')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape.corners.radii).toEqual([4, 4, 4, 4])
    })

    it('expand toggle reveals 4 per-corner inputs', async () => {
      renderPanel(testDoc, ['r1'])
      expect(screen.queryByRole('textbox', { name: 'Top Left' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Expand corner radius' }))

      expect(field('Top Left')).toBeInTheDocument()
      expect(field('Top Right')).toBeInTheDocument()
      expect(field('Bottom Right')).toBeInTheDocument()
      expect(field('Bottom Left')).toBeInTheDocument()
    })

    it('collapse toggle returns to single uniform input', async () => {
      renderPanel(testDoc, ['r1'])

      await userEvent.click(screen.getByRole('button', { name: 'Expand corner radius' }))
      expect(screen.queryByRole('textbox', { name: 'Corner Radius' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Collapse corner radius' }))
      expect(field('Corner Radius')).toBeInTheDocument()
    })

    it('editing one corner updates only that corner', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.click(screen.getByRole('button', { name: 'Expand corner radius' }))

      await userEvent.clear(field('Top Left'))
      await userEvent.type(field('Top Left'), '3')
      await userEvent.keyboard('{Enter}')

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape.corners.radii).toEqual([3, 0, 0, 0])
    })

    it('per-corner fields show correct values for non-uniform radii', async () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [1, 2, 3, 4] } }],
      }
      renderPanel(doc, ['r1'])

      await userEvent.click(screen.getByRole('button', { name: 'Expand corner radius' }))

      expect(field('Top Left')).toHaveValue('1')
      expect(field('Top Right')).toHaveValue('2')
      expect(field('Bottom Right')).toHaveValue('3')
      expect(field('Bottom Left')).toHaveValue('4')
    })

    it('clamps radius to non-negative on commit', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '-5')
      await userEvent.keyboard('{Enter}')

      expect(field('Corner Radius')).toHaveValue('0')
      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape.corners.radii).toEqual([0, 0, 0, 0])
    })

    it('re-syncs the field to the command-clamped value after Enter (max = min(w,h)/2)', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '100')
      await userEvent.keyboard('{Enter}')

      expect(field('Corner Radius')).toHaveValue('4')
      expect(store.get(activeIconAtom).shapes[0].corners.radii).toEqual([4, 4, 4, 4])
    })

    it('reverts on Escape without committing', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      const before = store.get(activeIconAtom).shapes[0]

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '99')
      await userEvent.keyboard('{Escape}')

      expect(field('Corner Radius')).toHaveValue('0')
      expect(store.get(activeIconAtom).shapes[0]).toBe(before)
    })

    it('commits on blur', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '4')
      await userEvent.tab()

      const shape = store.get(activeIconAtom).shapes[0]
      expect(shape.corners.radii).toEqual([4, 4, 4, 4])
    })

    it('is undoable via the undo command', async () => {
      const { store } = renderPanel(testDoc, ['r1'])

      await userEvent.clear(field('Corner Radius'))
      await userEvent.type(field('Corner Radius'), '4')
      await userEvent.keyboard('{Enter}')

      expect(store.get(activeIconAtom).shapes[0].corners.radii).toEqual([4, 4, 4, 4])
      expect(store.get(canUndoAtom)).toBe(true)

      act(() => {
        store.set(undoCommand)
      })

      expect(store.get(activeIconAtom).shapes[0].corners.radii).toEqual([0, 0, 0, 0])
    })

    it('arrow-key steps the uniform radius in the document', async () => {
      const { store } = renderPanel(testDoc, ['r1'])
      await userEvent.click(field('Corner Radius'))
      await userEvent.keyboard('{ArrowUp}')

      expect(field('Corner Radius')).toHaveValue('1')
      expect(store.get(activeIconAtom).shapes[0].corners.radii).toEqual([1, 1, 1, 1])
    })

    it('Shift+Arrow coarse-steps radius (×10)', async () => {
      const doc: Icon = { ...testDoc, shapes: [{ ...testDoc.shapes[0], width: 40, height: 40 }] }
      renderPanel(doc, ['r1'])
      await userEvent.click(field('Corner Radius'))
      await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')

      expect(field('Corner Radius')).toHaveValue('10')
    })

    it('Alt+Arrow fine-steps radius (×0.1)', async () => {
      renderPanel(testDoc, ['r1'])
      await userEvent.click(field('Corner Radius'))
      await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}')

      expect(field('Corner Radius')).toHaveValue('0.1')
    })
  })
  describe.each([
    { label: 'Corner Radius', expand: false },
    { label: 'Top Left', expand: true },
  ])('radius field "$label"', ({ label, expand }) => {
    const radiusOf = (radii: number[]) => (expand ? radii[0] : radii)

    async function renderRadius(doc: Icon = testDoc, selectedIds: string[] = ['r1']) {
      const result = renderPanel(doc, selectedIds)
      if (expand) {
        await userEvent.click(screen.getByRole('button', { name: 'Expand corner radius' }))
      }
      return result
    }

    function radii(store: ReturnType<typeof renderPanel>['store'], index = 0) {
      return radiusOf(store.get(activeIconAtom).shapes[index].corners.radii)
    }

    it('shows the clamped radius after Enter while focused, in one undo step', async () => {
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field(label))
      await userEvent.type(field(label), '100')
      await userEvent.keyboard('{Enter}')

      expect(field(label)).toHaveFocus()
      expect(field(label)).toHaveValue('4')
      expect(radii(store)).toEqual(expand ? 4 : [4, 4, 4, 4])
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('restores the document value and anchor after an invalid entry', async () => {
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field(label))
      await userEvent.type(field(label), 'abc')
      await userEvent.keyboard('{Enter}')
      expect(field(label)).toHaveValue('0')

      await userEvent.clear(field(label))
      await userEvent.type(field(label), '0')
      await userEvent.keyboard('{Enter}')

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('restores the document value after an empty entry', async () => {
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field(label))
      await userEvent.tab()

      expect(field(label)).toHaveValue('0')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('writes each step of a held key and makes the run one undo step', async () => {
      const user = userEvent.setup()
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field(label))

      await user.keyboard('{ArrowUp>2}')
      expect(field(label)).toHaveValue('2')
      expect(radii(store)).toEqual(expand ? 2 : [2, 2, 2, 2])

      await user.keyboard('{/ArrowUp}')
      expect(radii(store)).toEqual(expand ? 2 : [2, 2, 2, 2])
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)

      undo(store)
      expect(radii(store)).toEqual(expand ? 0 : [0, 0, 0, 0])
    })

    it('shows the clamped radius during a run and steps down from it', async () => {
      const user = userEvent.setup()
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field(label))

      await user.keyboard('{ArrowUp>7}')
      expect(field(label)).toHaveValue('4')
      expect(radii(store)).toEqual(expand ? 4 : [4, 4, 4, 4])

      await user.keyboard('{ArrowDown>1}')
      expect(field(label)).toHaveValue('3')
      expect(radii(store)).toEqual(expand ? 3 : [3, 3, 3, 3])

      await user.keyboard('{/ArrowUp}{/ArrowDown}')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('commits the run on blur while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = await renderRadius()
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field(label))

      await user.keyboard('{ArrowUp>1}')
      await user.tab()
      await user.keyboard('{/ArrowUp}')

      expect(radii(store)).toEqual(expand ? 1 : [1, 1, 1, 1])
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
    })

    it('restores the start on Escape while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = await renderRadius()
      const before = store.get(activeIconAtom)
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field(label))

      await user.keyboard('{ArrowUp>2}{Escape}{/ArrowUp}')

      expect(field(label)).toHaveValue('0')
      expect(store.get(activeIconAtom)).toBe(before)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('stops at 0 when stepping down', async () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [{ ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [3, 3, 3, 3] } }],
      }
      const { store } = await renderRadius(doc)

      await userEvent.click(field(label))
      await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')
      expect(field(label)).toHaveValue('0')

      await userEvent.keyboard('{Enter}')
      expect(radii(store)).toEqual(expand ? 0 : [0, 0, 0, 0])
    })

    it('shows Mixed when the selection disagrees and ignores arrow keys', async () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [
          { ...testDoc.shapes[0], corners: { ...DEFAULT_CORNERS, radii: [2, 2, 2, 2] } },
          { ...testDoc.shapes[1], corners: { ...DEFAULT_CORNERS, radii: [3, 3, 3, 3] } },
          testDoc.shapes[2],
        ],
      }
      const { store } = await renderRadius(doc, ['r1', 'r2'])
      const stackBefore = store.get(undoStackAtom).length

      expect(field(label)).toHaveValue('')
      expect(field(label)).toHaveAttribute('placeholder', 'Mixed')

      await userEvent.click(field(label))
      await userEvent.keyboard('{ArrowUp}')

      expect(field(label)).toHaveValue('')

      await userEvent.tab()
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })
  })

  describe('smoothing field', () => {
    const smoothDoc = (smoothing: number): Icon => ({
      ...testDoc,
      shapes: [
        {
          ...testDoc.shapes[0],
          corners: { ...DEFAULT_CORNERS, radii: [4, 4, 4, 4], style: 'smooth', smoothing },
        },
        testDoc.shapes[1],
        testDoc.shapes[2],
      ],
    })

    const smoothingOf = (store: ReturnType<typeof renderPanel>['store']) =>
      store.get(activeIconAtom).shapes[0].corners.smoothing

    it('applies each arrow step immediately and adds no history entry on Enter', async () => {
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.click(field('Smoothing'))
      await userEvent.keyboard('{ArrowUp}')
      expect(smoothingOf(store)).toBe(51)
      await userEvent.keyboard('{ArrowUp}')
      expect(smoothingOf(store)).toBe(52)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 2)

      await userEvent.keyboard('{Enter}')

      expect(field('Smoothing')).toHaveValue('52')
      expect(smoothingOf(store)).toBe(52)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 2)
    })

    it('makes a held run one undo step', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Smoothing'))

      await user.keyboard('{ArrowUp>10}{/ArrowUp}')

      expect(smoothingOf(store)).toBe(60)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 1)
      undo(store)
      expect(smoothingOf(store)).toBe(50)
    })

    it('moves the slider thumb with a run in the field', async () => {
      const user = userEvent.setup()
      renderPanel(smoothDoc(50), ['r1'])
      await user.click(field('Smoothing'))

      await user.keyboard('{ArrowUp>3}')

      expect(field('Smoothing')).toHaveValue('53')
      expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '53')
    })

    it('restores the start on Escape while the key is held', async () => {
      const user = userEvent.setup()
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length
      await user.click(field('Smoothing'))

      await user.keyboard('{ArrowUp>4}{Escape}{/ArrowUp}')

      expect(field('Smoothing')).toHaveValue('50')
      expect(smoothingOf(store)).toBe(50)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('commits a typed value equal to the pre-step value after a step', async () => {
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.click(field('Smoothing'))
      await userEvent.keyboard('{ArrowUp}')
      await userEvent.clear(field('Smoothing'))
      await userEvent.type(field('Smoothing'), '50')
      await userEvent.keyboard('{Enter}')

      expect(field('Smoothing')).toHaveValue('50')
      expect(smoothingOf(store)).toBe(50)
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore + 2)
    })

    it('stays between 0 and 100 when stepping', async () => {
      const { store } = renderPanel(smoothDoc(95), ['r1'])

      await userEvent.click(field('Smoothing'))
      await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')
      expect(field('Smoothing')).toHaveValue('100')
      expect(smoothingOf(store)).toBe(100)

      await userEvent.keyboard(
        '{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}',
      )
      expect(field('Smoothing')).toHaveValue('0')
      expect(smoothingOf(store)).toBe(0)
    })

    it('shows the stored value after Enter while focused', async () => {
      const { store } = renderPanel(smoothDoc(50), ['r1'])

      await userEvent.clear(field('Smoothing'))
      await userEvent.type(field('Smoothing'), '250')
      await userEvent.keyboard('{Enter}')

      expect(field('Smoothing')).toHaveFocus()
      expect(field('Smoothing')).toHaveValue('100')
      expect(smoothingOf(store)).toBe(100)
    })

    it('restores the document value and anchor after an invalid entry', async () => {
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Smoothing'))
      await userEvent.type(field('Smoothing'), 'abc')
      await userEvent.keyboard('{Enter}')
      expect(field('Smoothing')).toHaveValue('50')

      await userEvent.clear(field('Smoothing'))
      await userEvent.type(field('Smoothing'), '50')
      await userEvent.keyboard('{Enter}')

      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('restores the document value after an empty entry', async () => {
      const { store } = renderPanel(smoothDoc(50), ['r1'])
      const stackBefore = store.get(undoStackAtom).length

      await userEvent.clear(field('Smoothing'))
      await userEvent.tab()

      expect(field('Smoothing')).toHaveValue('50')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })

    it('shows Mixed when the selection disagrees and ignores arrow keys', async () => {
      const doc: Icon = {
        ...testDoc,
        shapes: [
          {
            ...testDoc.shapes[0],
            corners: { ...DEFAULT_CORNERS, radii: [4, 4, 4, 4], style: 'smooth', smoothing: 30 },
          },
          {
            ...testDoc.shapes[1],
            corners: { ...DEFAULT_CORNERS, radii: [4, 4, 4, 4], style: 'smooth', smoothing: 70 },
          },
          testDoc.shapes[2],
        ],
      }
      const { store } = renderPanel(doc, ['r1', 'r2'])
      const stackBefore = store.get(undoStackAtom).length

      expect(field('Smoothing')).toHaveValue('')
      expect(field('Smoothing')).toHaveAttribute('placeholder', 'Mixed')

      await userEvent.click(field('Smoothing'))
      await userEvent.keyboard('{ArrowUp}')
      await userEvent.tab()

      expect(field('Smoothing')).toHaveValue('')
      expect(store.get(undoStackAtom)).toHaveLength(stackBefore)
    })
  })
})
