import { act } from '@testing-library/react'
import { useAtomValue } from 'jotai'
import { Profiler } from 'react'
import { describe, expect, it } from 'vitest'

import { selectTool } from '@/features/toolbar/tools/select'
import { effectiveHoveredShapeIdAtom } from '@/store/atoms/hover'
import { activeIconAtom, shapeAtomsAtom } from '@/store/atoms/project'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { renderWithStore } from '@/test/renderWithStore'
import { seedSelection } from '@/test/seedSelection'
import { down, drag, dragStart, drive, hover, up } from '@/test/toolEvents'

import { ShapeRenderer } from './ShapeRenderer'

const IDS = ['a', 'b', 'c']

function ProfiledShapes({ renders }: { renders: Map<string, number> }) {
  const shapeAtoms = useAtomValue(shapeAtomsAtom)
  return (
    <svg>
      {shapeAtoms.map((shapeAtom, i) => {
        const id = IDS[i] ?? String(i)
        return (
          <Profiler key={id} id={id} onRender={() => renders.set(id, (renders.get(id) ?? 0) + 1)}>
            <ShapeRenderer shapeAtom={shapeAtom} />
          </Profiler>
        )
      })}
    </svg>
  )
}

function setup(selection: string[]) {
  const renders = new Map<string, number>()
  const { store } = renderWithStore(<ProfiledShapes renders={renders} />, (s) => {
    s.set(
      activeIconAtom,
      makeIcon(IDS.map((id, i) => makeRect({ id, x: i * 10, y: 0, width: 4, height: 4 }))),
    )
    seedSelection(s, selection)
  })
  renders.clear()
  const tool = drive(selectTool, store)
  const send = (ev: Parameters<typeof tool.send>[0]) => {
    act(() => {
      tool.send(ev)
    })
  }
  return { renders, send, hovered: () => store.get(effectiveHoveredShapeIdAtom) }
}

describe('ShapeRenderer', () => {
  it('a move re-renders no ShapeRenderer of a shape outside the move set', () => {
    const { renders, send } = setup(['a'])

    send(down([11, 1], { hit: { kind: 'shape', id: 'b' } }))
    send(dragStart([11, 1], [12, 1], { hit: { kind: 'shape', id: 'b' } }))
    send(drag([15, 3]))
    send(drag([18, 5]))

    expect(renders.get('a')).toBeUndefined()
    expect(renders.get('c')).toBeUndefined()
    expect(renders.get('b')).toBe(3)

    send(up([18, 5], { wasDrag: true }))

    expect(renders.get('a')).toBeUndefined()
    expect(renders.get('c')).toBeUndefined()
  })

  it('a move of a multi-selection re-renders only the moved shapes', () => {
    const { renders, send } = setup(['a', 'b'])

    send(down([1, 1], { hit: { kind: 'shape', id: 'a' } }))
    send(dragStart([1, 1], [2, 1], { hit: { kind: 'shape', id: 'a' } }))
    send(drag([5, 3]))

    expect(renders.get('a')).toBe(2)
    expect(renders.get('b')).toBe(2)
    expect(renders.get('c')).toBeUndefined()
  })

  it('a hover change re-renders no ShapeRenderer', () => {
    const { renders, send, hovered } = setup([])

    send(hover([1, 1], { kind: 'shape', id: 'a' }))
    expect(hovered()).toBe('a')
    send(hover([11, 1], { kind: 'shape', id: 'b' }))
    send(hover([30, 30]))
    send({ type: 'leave' })

    expect(renders.size).toBe(0)
  })
})
