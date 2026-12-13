import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CanvasStage } from '@/features/canvas/CanvasStage'
import { DEFAULT_CORNERS } from '@/lib/geometry/corner-radius'
import { showDesignGridAtom } from '@/store/atoms/designGrid'
import { activeIconAtom } from '@/store/atoms/project'
import { selectShapesCommand } from '@/store/commands/selectionCommands'
import { seedDraw } from '@/test/fixtures/draw'
import { renderWithStore } from '@/test/renderWithStore'
import type { Icon } from '@/types/shapes'

const seededDoc: Icon = {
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
      x: 4,
      y: 4,
      width: 16,
      height: 16,
      fill: '#000',
      corners: DEFAULT_CORNERS,
    },
  ],
}

// Shapes are the <rect>s that aren't canvas helpers; every helper carries a test id.
const SHAPE_RECTS = 'rect:not([data-testid])'

function makeSvgRef(): React.RefObject<SVGSVGElement | null> {
  return { current: null }
}

describe('CanvasStage', () => {
  it('renders a <rect> with the seeded shape attributes', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const rect = container.querySelector('rect[fill="#000"]')
    expect(rect).not.toBeNull()
    expect(rect?.getAttribute('x')).toBe('4')
    expect(rect?.getAttribute('y')).toBe('4')
    expect(rect?.getAttribute('width')).toBe('16')
    expect(rect?.getAttribute('height')).toBe('16')
    expect(rect?.getAttribute('fill')).toBe('#000')
  })

  it('renders the canvas with the document viewBox', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24')
  })

  it('renders one <rect> per shape in the document', () => {
    const doc: Icon = {
      ...seededDoc,
      shapes: [
        { ...seededDoc.shapes[0], id: 'r1' },
        { ...seededDoc.shapes[0], id: 'r2', x: 10 },
      ],
    }
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, doc)
    })

    expect(container.querySelectorAll('rect[fill="#000"]')).toHaveLength(2)
  })

  it('draws the Pixel Grid below every shape', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const svg = container.querySelector('svg')
    expect(svg?.firstElementChild?.querySelector('[data-testid="pixel-grid"]')).not.toBeNull()
  })

  it('sets overflow visible so the edge grid lines are not clipped', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('overflow')).toBe('visible')
  })

  it('renders the draw draft and its selection overlay bbox', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, { ...seededDoc, shapes: [] })
      seedDraw(store, { x: 2, y: 2, width: 8, height: 6 })
    })

    expect(container.querySelectorAll(SHAPE_RECTS)).toHaveLength(1)
    expect(container.querySelector('rect[x="2"][y="2"][width="8"][height="6"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="selection-overlay"]')).not.toBeNull()
  })

  it('mounts SelectionOverlay when a shape is selected', () => {
    const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
      store.set(activeIconAtom, seededDoc)
      store.set(selectShapesCommand, ['r1'])
    })

    expect(container.querySelector('rect[vector-effect="non-scaling-stroke"]')).not.toBeNull()
  })

  describe('Design Grid', () => {
    function renderStage(show: boolean, doc: Icon = seededDoc) {
      return renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
        store.set(activeIconAtom, doc)
        store.set(showDesignGridAtom, show)
      })
    }

    const designGrid = (c: HTMLElement) => c.querySelector('[data-testid="design-grid"]')
    const pixelGrid = (c: HTMLElement) => c.querySelector('[data-testid="pixel-grid"]')

    it('is hidden on load and the Pixel Grid is shown', () => {
      const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
        store.set(activeIconAtom, seededDoc)
      })

      expect(designGrid(container)).toBeNull()
      expect(pixelGrid(container)).not.toBeNull()
    })

    it('replaces the Pixel Grid while the setting is on', () => {
      const { container } = renderStage(true)

      expect(designGrid(container)).not.toBeNull()
      expect(pixelGrid(container)).toBeNull()
    })

    it('gives the Pixel Grid back when the setting is turned off', () => {
      const { container, store } = renderStage(true)

      act(() => {
        store.set(showDesignGridAtom, false)
      })

      expect(designGrid(container)).toBeNull()
      expect(pixelGrid(container)).not.toBeNull()
    })

    it('shows the Pixel Grid for a viewBox other than 0 0 24 24, even with the setting on', () => {
      const { container } = renderStage(true, { ...seededDoc, viewBox: [0, 0, 32, 32] })

      expect(designGrid(container)).toBeNull()
      expect(pixelGrid(container)).not.toBeNull()
    })

    it('is drawn above every shape and below the selection overlay', () => {
      const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
        store.set(activeIconAtom, seededDoc)
        store.set(showDesignGridAtom, true)
        store.set(selectShapesCommand, ['r1'])
      })

      const layers = [...container.querySelectorAll('*')]
      const gridIndex = layers.findIndex((el) => el === designGrid(container))
      const shapeIndex = layers.findIndex((el) => el.matches(SHAPE_RECTS))
      const overlayIndex = layers.findIndex((el) => el.matches('[data-testid="selection-overlay"]'))
      expect(shapeIndex).toBeGreaterThan(-1)
      expect(gridIndex).toBeGreaterThan(shapeIndex)
      expect(overlayIndex).toBeGreaterThan(gridIndex)
    })

    it('is drawn above the draw draft', () => {
      const { container } = renderWithStore(<CanvasStage svgRef={makeSvgRef()} />, (store) => {
        store.set(activeIconAtom, { ...seededDoc, shapes: [] })
        store.set(showDesignGridAtom, true)
        seedDraw(store, { x: 2, y: 2, width: 8, height: 6 })
      })

      const layers = [...container.querySelectorAll('*')]
      const draftIndex = layers.findIndex((el) => el.matches(SHAPE_RECTS))
      expect(draftIndex).toBeGreaterThan(-1)
      expect(layers.findIndex((el) => el === designGrid(container))).toBeGreaterThan(draftIndex)
    })

    it('ignores pointer events', () => {
      const { container } = renderStage(true)

      expect(designGrid(container)?.getAttribute('pointer-events')).toBe('none')
    })

    it('adds no element that counts as a shape', () => {
      const { container } = renderStage(true)

      expect(container.querySelectorAll('rect').length).toBeGreaterThan(1)
      expect(container.querySelectorAll(SHAPE_RECTS)).toHaveLength(1)
    })
  })
})
