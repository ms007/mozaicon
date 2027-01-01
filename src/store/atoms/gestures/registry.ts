import { type Atom, atom, type Getter } from 'jotai'
import { selectAtom } from 'jotai/utils'
import { atomFamily } from 'jotai-family'
import { match } from 'ts-pattern'

import { type Rect, rectEqual, translateRect } from '@/lib/geometry/rect'
import { shapeEqual } from '@/lib/geometry/shapeEqual'
import { bboxOf, bboxOfMany } from '@/lib/svg/bbox'
import { shapeAtom } from '@/store/atoms/project'
import { visibleSelectionBboxAtom } from '@/store/atoms/selection'
import type { Shape } from '@/types/shapes'

import {
  type ActiveGesture,
  activeGestureAtom,
  type DisplayContribution,
  type TranslationDraft,
} from './activeGesture'
import { paintPreviewDraftAtom, paintPreviewDraftForShapeAtom } from './paintPreview'

export { activeGestureAtom }

export const isFrozenAtom = atom((get) => {
  const gesture = get(activeGestureAtom)
  if (gesture === null) return false
  return (
    match(gesture)
      .with({ kind: 'move' }, { kind: 'nudge' }, { kind: 'resize' }, { kind: 'draw' }, () => true)
      // A marquee only commits a selection on the up, so a field's blur commit
      // during it must still apply.
      .with({ kind: 'marquee' }, () => false)
      .exhaustive()
  )
})
isFrozenAtom.debugLabel = 'isFrozenAtom'

export const canStartNudgeAtom = atom(
  (get) => get(activeGestureAtom) === null && get(paintPreviewDraftAtom) === null,
)
canStartNudgeAtom.debugLabel = 'canStartNudgeAtom'

// Bbox of the frozen ids, not the live selection bbox: the two diverge when the
// selection contains locked shapes that the gesture excludes.
function translationDisplay({ ids, dx, dy }: TranslationDraft, get: Getter): DisplayContribution {
  const shapes = ids
    .map((id) => get(shapeAtom(id)))
    .filter((s) => s !== undefined)
    .filter((s) => s.visible)
  const bbox = bboxOfMany(shapes)
  return bbox ? { kind: 'rect', value: translateRect(bbox, dx, dy) } : { kind: 'hide' }
}

function marqueeDisplay(previewIds: readonly string[], additive: boolean, get: Getter) {
  const shapes = previewIds.map((id) => get(shapeAtom(id))).filter((s) => s !== undefined)
  const preview = bboxOfMany(shapes)
  if (preview) return { kind: 'rect', value: preview } satisfies DisplayContribution
  if (additive) return { kind: 'hide' } satisfies DisplayContribution
  return { kind: 'passThrough' } satisfies DisplayContribution
}

function displayOf(gesture: ActiveGesture, get: Getter): DisplayContribution {
  return match<ActiveGesture, DisplayContribution>(gesture)
    .with({ kind: 'move' }, { kind: 'nudge' }, ({ draft }) => translationDisplay(draft, get))
    .with({ kind: 'resize' }, ({ shapes }) => {
      const union = bboxOfMany(Object.values(shapes))
      return union ? { kind: 'rect', value: union } : { kind: 'passThrough' }
    })
    .with({ kind: 'draw' }, ({ shape }) => ({ kind: 'rect', value: bboxOf(shape) }))
    .with({ kind: 'marquee' }, ({ previewIds, additive }) =>
      marqueeDisplay(previewIds, additive, get),
    )
    .exhaustive()
}

const rawDisplayedSelectionBboxAtom = atom((get): Rect | null => {
  const gesture = get(activeGestureAtom)
  if (gesture === null) return get(visibleSelectionBboxAtom)
  return match(displayOf(gesture, get))
    .with({ kind: 'rect' }, ({ value }) => value)
    .with({ kind: 'hide' }, () => null)
    .with({ kind: 'passThrough' }, () => get(visibleSelectionBboxAtom))
    .exhaustive()
})

export const displayedSelectionBboxAtom = selectAtom(
  rawDisplayedSelectionBboxAtom,
  (bbox) => bbox,
  rectEqual,
)
displayedSelectionBboxAtom.debugLabel = 'displayedSelectionBboxAtom'

type Offset = { dx: number; dy: number }

function offsetOf(gesture: ActiveGesture | null, id: string): Offset | null {
  if (gesture === null) return null
  return match(gesture)
    .with({ kind: 'move' }, { kind: 'nudge' }, ({ draft }) =>
      draft.ids.includes(id) ? { dx: draft.dx, dy: draft.dy } : null,
    )
    .with({ kind: 'resize' }, { kind: 'draw' }, { kind: 'marquee' }, () => null)
    .exhaustive()
}

function offsetEqual(a: Offset | null, b: Offset | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  return a.dx === b.dx && a.dy === b.dy
}

function geometryOverrideOf(gesture: ActiveGesture | null, id: string): Shape | null {
  if (gesture === null) return null
  return match(gesture)
    .with({ kind: 'resize' }, ({ shapes }) => shapes[id] ?? null)
    .with({ kind: 'move' }, { kind: 'nudge' }, { kind: 'draw' }, { kind: 'marquee' }, () => null)
    .exhaustive()
}

const offsetForShapeAtom = atomFamily((id: string) =>
  selectAtom(activeGestureAtom, (gesture) => offsetOf(gesture, id), offsetEqual),
)

const geometryOverrideForShapeAtom = atomFamily((id: string) =>
  selectAtom(activeGestureAtom, (gesture) => geometryOverrideOf(gesture, id), shapeEqual),
)

export type RenderedShape = { shape: Shape; offset: Offset | null }

// Each input is a selector with its own equality, so a shape no gesture touches
// keeps its value by reference and its renderer does not re-render.
export const renderedShapeAtom = atomFamily(
  (id: string): Atom<RenderedShape | undefined> =>
    atom((get) => {
      const base = get(shapeAtom(id))
      if (!base) return undefined
      const override = get(geometryOverrideForShapeAtom(id))
      const paint = get(paintPreviewDraftForShapeAtom(id))
      const offset = get(offsetForShapeAtom(id))
      const shape = override ?? base
      return { shape: paint ? { ...shape, ...paint } : shape, offset }
    }),
)
