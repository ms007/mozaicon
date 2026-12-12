import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { switchTool } from '@/features/canvas/input/activeTool'
import { LayersPanel } from '@/features/layers/LayersPanel'
import { activeIconAtom } from '@/store/atoms/project'
import { renderArtboard } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { seedSelection } from '@/test/seedSelection'
import type { Shape } from '@/types/shapes'

// Client px map to viewBox units at CTM_SCALE 2. A hover is a pointermove with
// no button held, fired on the element a browser would hit.

const a = makeRect({ id: 'a', name: 'A', x: 0, y: 0, width: 4, height: 4, fill: '#000000' })
const b = makeRect({ id: 'b', name: 'B', x: 10, y: 10, width: 4, height: 4, fill: '#000000' })
const locked = makeRect({
  id: 'locked',
  name: 'Locked',
  x: 16,
  y: 0,
  width: 4,
  height: 4,
  fill: '#000000',
  locked: true,
})
const shapes: Shape[] = [a, b, locked]

const scrollIntoView = vi.fn()

afterEach(() => {
  scrollIntoView.mockReset()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

function setup(selection: string[] = []) {
  Element.prototype.scrollIntoView = scrollIntoView
  const h = renderArtboard(
    (store) => {
      store.set(activeIconAtom, makeIcon(shapes))
      switchTool(store, 'select')
      seedSelection(store, selection)
    },
    <LayersPanel />,
  )
  const shapeElement = (id: string) => {
    const el = h.shapeElements().at(shapes.findIndex((s) => s.id === id))
    if (!el) throw new Error(`shape ${id} not rendered`)
    return el
  }
  const hoverOver = (target: Element, at: [number, number]) => {
    h.fire(target, 'pointermove', at, { buttons: 0 })
    h.frames.flush()
  }
  const highlight = () => h.svg.querySelector('[data-testid="hover-highlight"]')
  const row = (id: string) => {
    const el = document.querySelector(`[data-layer-id="${id}"] [data-slot="layer-item"]`)
    if (!(el instanceof HTMLElement)) throw new Error(`layer row ${id} not rendered`)
    return el
  }
  return { ...h, shapeElement, hoverOver, highlight, row }
}

describe('Artboard: canvas hover', () => {
  it('H-01: hovering an unselected shape outlines it and styles its layer row', () => {
    const h = setup()

    h.hoverOver(h.shapeElement('b'), [24, 24])

    expect(h.highlight()?.getAttribute('x')).toBe('10')
    expect(h.svg.querySelectorAll('[data-handle]')).toHaveLength(0)
    expect(h.row('b').dataset.hovered).toBe('true')
    expect(h.row('a').dataset.hovered).toBe('false')
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('H-02: a selected shape and empty canvas get no highlight', () => {
    const h = setup(['a'])

    h.hoverOver(h.shapeElement('a'), [2, 2])
    expect(h.highlight()).toBeNull()
    expect(h.row('a').dataset.hovered).toBe('false')

    h.hoverOver(h.shapeElement('b'), [24, 24])
    h.hoverOver(h.artboard, [60, 60])
    expect(h.highlight()).toBeNull()
  })

  it('H-03: with a draw tool active, a shape gets no highlight', () => {
    const h = setup()
    act(() => {
      switchTool(h.store, 'rect')
    })

    h.hoverOver(h.shapeElement('b'), [24, 24])

    expect(h.highlight()).toBeNull()
    expect(h.row('b').dataset.hovered).toBe('false')
  })

  it('H-04: no canvas hover during a press on empty canvas', () => {
    const h = setup()
    h.hoverOver(h.shapeElement('b'), [24, 24])

    h.down([60, 60])
    expect(h.highlight()).toBeNull()
    h.fire(h.shapeElement('b'), 'pointermove', [24, 24])
    h.frames.flush()
    expect(h.highlight()).toBeNull()

    h.up([24, 24])
  })

  it('H-05: a pointerleave from a shape inside the Artboard keeps the highlight', () => {
    const h = setup()
    h.hoverOver(h.shapeElement('b'), [24, 24])

    h.fire(h.shapeElement('b'), 'pointerleave', [24, 24], { buttons: 0 })

    expect(h.highlight()?.getAttribute('x')).toBe('10')
    expect(h.row('b').dataset.hovered).toBe('true')
  })

  it('H-05: leaving the Artboard clears the highlight', () => {
    const h = setup()
    h.hoverOver(h.shapeElement('b'), [24, 24])

    h.fire(h.artboard, 'pointerleave', [500, 500], { buttons: 0 })

    expect(h.highlight()).toBeNull()
    expect(h.row('b').dataset.hovered).toBe('false')
  })

  it('H-06: hovering the layer row of a shape outlines it on the canvas', () => {
    const h = setup()

    fireEvent.pointerEnter(h.row('b').parentElement as Element)
    expect(h.highlight()?.getAttribute('x')).toBe('10')

    fireEvent.pointerLeave(h.row('b').parentElement as Element)
    expect(h.highlight()).toBeNull()
  })

  it('H-06: hovering the layer row of a locked shape highlights nothing on the canvas', () => {
    const h = setup()

    fireEvent.pointerEnter(h.row('locked').parentElement as Element)

    expect(h.highlight()).toBeNull()
    expect(screen.getByText('Locked')).toBeInTheDocument()
  })
})
