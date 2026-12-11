import { describe, expect, it } from 'vitest'

import { hitTest, isCanvasTarget } from './hitTest'

const SVG_NS = 'http://www.w3.org/2000/svg'

function build() {
  const artboard = document.createElement('div')
  const svg = document.createElementNS(SVG_NS, 'svg')
  const shape = document.createElementNS(SVG_NS, 'g')
  shape.setAttribute('data-hit', 'shape')
  shape.setAttribute('data-id', 's1')
  const shapeChild = document.createElementNS(SVG_NS, 'rect')
  shape.appendChild(shapeChild)
  const handle = document.createElementNS(SVG_NS, 'circle')
  handle.setAttribute('data-hit', 'handle')
  handle.setAttribute('data-handle-hit', 'se')
  const background = document.createElementNS(SVG_NS, 'rect')
  svg.append(background, shape, handle)
  const chrome = document.createElement('button')
  artboard.append(svg, chrome)
  return { artboard, svg, shape, shapeChild, handle, background, chrome }
}

describe('isCanvasTarget', () => {
  it('accepts the Artboard div itself, the padding ring', () => {
    const { artboard, svg } = build()
    expect(isCanvasTarget(artboard, artboard, svg)).toBe(true)
  })

  it('accepts the svg and anything inside it', () => {
    const { artboard, svg, shapeChild } = build()
    expect(isCanvasTarget(svg, artboard, svg)).toBe(true)
    expect(isCanvasTarget(shapeChild, artboard, svg)).toBe(true)
  })

  it('G-07: rejects chrome inside the Artboard but outside the svg', () => {
    const { artboard, svg, chrome } = build()
    expect(isCanvasTarget(chrome, artboard, svg)).toBe(false)
  })

  it('rejects targets outside the Artboard and non-elements', () => {
    const { artboard, svg } = build()
    expect(isCanvasTarget(document.body, artboard, svg)).toBe(false)
    expect(isCanvasTarget(null, artboard, svg)).toBe(false)
    expect(isCanvasTarget(window, artboard, svg)).toBe(false)
  })
})

describe('hitTest', () => {
  it('finds the shape through the closest data-hit ancestor', () => {
    const { shapeChild, shape } = build()
    expect(hitTest(shapeChild)).toEqual({ kind: 'shape', id: 's1' })
    expect(hitTest(shape)).toEqual({ kind: 'shape', id: 's1' })
  })

  it('finds a handle with its position', () => {
    const { handle } = build()
    expect(hitTest(handle)).toEqual({ kind: 'handle', position: 'se' })
  })

  it('maps anything without data-hit to empty', () => {
    const { artboard, background } = build()
    expect(hitTest(artboard)).toEqual({ kind: 'empty' })
    expect(hitTest(background)).toEqual({ kind: 'empty' })
  })

  it('maps a malformed marker to empty', () => {
    const { handle, shape } = build()
    handle.setAttribute('data-handle-hit', 'middle')
    shape.removeAttribute('data-id')
    expect(hitTest(handle)).toEqual({ kind: 'empty' })
    expect(hitTest(shape)).toEqual({ kind: 'empty' })
  })
})
