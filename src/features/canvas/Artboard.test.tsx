import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Artboard } from '@/features/canvas/Artboard'
import { switchTool } from '@/features/canvas/input/activeTool'
import { toolStateAtom } from '@/features/canvas/input/applyTransition'
import { selectTool } from '@/features/toolbar/tools/select'
import { activeIconAtom } from '@/store/atoms/project'
import { firePointer, mockCapture, mockScreenCTM } from '@/test/artboard'
import { seedMove } from '@/test/fixtures/move'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { renderWithStore } from '@/test/renderWithStore'

const seededDoc = makeIcon([makeRect({ id: 'r1', name: 'Rect 1' })])

function getArtboardDiv(container: HTMLElement): HTMLDivElement {
  const el = container.querySelector<HTMLDivElement>('div.bg-card')
  if (!el) throw new Error('Artboard div not found')
  return el
}

function getCanvasSvg(container: HTMLElement): SVGSVGElement {
  const el = container.querySelector<SVGSVGElement>('svg[aria-label="Icon canvas"]')
  if (!el) throw new Error('Canvas svg not found')
  return el
}

describe('Artboard', () => {
  it('applies surface token classes', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const wrapper = getArtboardDiv(container)
    expect(wrapper).toHaveClass('bg-card', 'rounded-[28px]')
  })

  it('does not apply border or shadow classes', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const wrapper = getArtboardDiv(container)
    expect(wrapper.className).not.toMatch(/border/)
    expect(wrapper.className).not.toMatch(/shadow/)
  })

  it('sizes the canvas to 528 pixels and pads it by one unit of a 24×24 icon', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const svg = getCanvasSvg(container)
    expect(svg.getAttribute('width')).toBe('528')
    expect(svg.getAttribute('height')).toBe('528')
    expect(getArtboardDiv(container)).toHaveStyle({ padding: '22px' })
  })

  it('renders CanvasStage as a child', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    expect(container.querySelector('svg[aria-label="Icon canvas"]')).not.toBeNull()
  })

  it('applies the default cursor with the Select tool', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
    })

    const wrapper = getArtboardDiv(container)
    expect(wrapper).toHaveStyle({ cursor: 'default' })
  })

  it('applies crosshair cursor when a draw tool is active', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
      switchTool(store, 'rect')
    })

    const wrapper = getArtboardDiv(container)
    expect(wrapper).toHaveStyle({ cursor: 'crosshair' })
  })

  it('keeps the default cursor during a move', () => {
    const { container } = renderWithStore(<Artboard />, (store) => {
      store.set(activeIconAtom, seededDoc)
      seedMove(store, { ids: ['r1'], dx: 1, dy: 2 })
    })

    expect(getArtboardDiv(container)).not.toHaveClass('cursor-move')
  })

  it('pointerdown in padding presses the Select tool on empty canvas', () => {
    const { container, store } = renderWithStore(<Artboard />, (s) => {
      s.set(activeIconAtom, seededDoc)
    })

    const wrapper = getArtboardDiv(container)
    const { setCapture } = mockCapture(wrapper)
    mockScreenCTM(getCanvasSvg(container))

    act(() => {
      firePointer(wrapper, 'pointerdown', { clientX: 10, clientY: 10 })
    })

    expect(store.get(toolStateAtom(selectTool)).s).toBe('pressing-empty')
    expect(setCapture).toHaveBeenCalledWith(1)
  })

  it('pointerdown in padding takes capture when draw tool is active', () => {
    const { container } = renderWithStore(<Artboard />, (s) => {
      s.set(activeIconAtom, seededDoc)
      switchTool(s, 'rect')
    })

    const wrapper = getArtboardDiv(container)
    const { setCapture } = mockCapture(wrapper)
    mockScreenCTM(getCanvasSvg(container))

    act(() => {
      firePointer(wrapper, 'pointerdown', { clientX: 10, clientY: 10 })
    })

    expect(setCapture).toHaveBeenCalledWith(1)
  })

  it('pointerdown on a shape is a Select press on that shape, captured on the Artboard', () => {
    const { container, store } = renderWithStore(<Artboard />, (s) => {
      s.set(activeIconAtom, seededDoc)
    })

    const wrapper = getArtboardDiv(container)
    const { setCapture } = mockCapture(wrapper)
    mockScreenCTM(getCanvasSvg(container))

    const shapeEl = container.querySelector('rect[fill="none"]')
    if (!shapeEl) throw new Error('Shape element not found')

    act(() => {
      firePointer(shapeEl, 'pointerdown', { clientX: 10, clientY: 10 })
    })

    expect(store.get(toolStateAtom(selectTool)).s).toBe('pressing-shape')
    expect(setCapture).toHaveBeenCalledWith(1)
  })
})
