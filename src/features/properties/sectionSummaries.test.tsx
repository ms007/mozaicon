import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { foldedSectionsAtom, shrunkIslandsAtom } from '@/store/atoms/islands'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { renderWithStore } from '@/test/renderWithStore'
import { sectionIdSchema } from '@/types/islands'
import type { RectShape } from '@/types/shapes'

import { PropertiesPanel } from './PropertiesPanel'

beforeEach(() => {
  localStorage.clear()
})

function renderFolded(shapes: Partial<RectShape>[]) {
  const rects = shapes.map((shape, i) => makeRect({ id: `r${String(i)}`, ...shape }))
  renderWithStore(<PropertiesPanel />, (store) => {
    store.set(foldedSectionsAtom, sectionIdSchema.options)
    store.set(shrunkIslandsAtom, [])
    store.set(activeIconAtom, makeIcon(rects))
    store.set(
      selectShapesCommand,
      rects.map(({ id }) => id),
    )
  })
}

const title = (name: string) => screen.getByRole('button', { name })

const box = { x: 2, y: 3.5, width: 9, height: 7 }

describe('summaries of folded sections', () => {
  it.each([
    ['Position', '2, 3.5'],
    ['Layout', '9 × 7'],
    ['Corners', '0px'],
    ['Fill', '#ff0000'],
    ['Stroke', '#00ff00 · 2px'],
    ['Export', 'SVG'],
  ])('%s shows "%s"', (name, summary) => {
    renderFolded([{ ...box, fill: '#ff0000', stroke: '#00ff00', strokeWidth: 2 }])
    expect(title(name)).toHaveAccessibleDescription(summary)
  })

  it.each(['Position', 'Layout', 'Fill', 'Stroke'])('%s shows "Mixed"', (name) => {
    renderFolded([
      { ...box, fill: '#ff0000', stroke: '#00ff00', strokeWidth: 2 },
      { x: 2, y: 9, width: 9, height: 1, fill: '#0000ff', stroke: '#00ff00', strokeWidth: 3 },
    ])
    expect(title(name)).toHaveAccessibleDescription('Mixed')
  })

  it('shows "Mixed" when only some shapes have a fill', () => {
    renderFolded([
      { ...box, fill: '#ff0000' },
      { ...box, fill: undefined },
    ])
    expect(title('Fill')).toHaveAccessibleDescription('Mixed')
  })

  it('shows "None" without a stroke', () => {
    renderFolded([{ ...box, stroke: undefined }])
    expect(title('Stroke')).toHaveAccessibleDescription('None')
  })

  it('shows nothing for Position and Layout without a selection', () => {
    renderFolded([])
    expect(title('Position')).not.toHaveAccessibleDescription()
    expect(title('Layout')).not.toHaveAccessibleDescription()
  })
})
