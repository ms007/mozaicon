import { match } from 'ts-pattern'

import { computeMoveDraft } from '@/features/canvas/computeMoveDraft'
import type { CanvasEvent, PointerInfo } from '@/features/canvas/input/events'
import { pointerInfo } from '@/features/canvas/input/events'
import type { Vec2 } from '@/lib/geometry/vec2'
import { isSelectable, symmetricDifference } from '@/lib/selection'
import { bboxOfMany } from '@/lib/svg/bbox'
import { activeIconAtom } from '@/store/atoms/project'
import { normalizeSelection, selectedIdsAtom } from '@/store/atoms/selection'
import { snapToPixelGridAtom } from '@/store/atoms/snapToPixelGrid'
import { moveSelectionCommand, selectAndMoveCommand } from '@/store/commands/moveSelection'
import { selectShapesCommand, toggleSelectionCommand } from '@/store/commands/selectionCommands'

import { IDLE, type Idle } from './idle'
import {
  effectiveSnap,
  type GestureSnap,
  type InvertSnap,
  isInvertSnapHeld,
  withInvertSnapKey,
} from './invertSnap'
import {
  type ActiveGesture,
  type Commit,
  commit,
  type Read,
  stay,
  to,
  type Transition,
  type TranslationDraft,
} from './types'

export type ClickMoveState =
  | ({ s: 'pressing-shape'; origin: PointerInfo; id: string } & InvertSnap)
  | ({
      s: 'moving'
      origin: PointerInfo
      current: PointerInfo
      ids: string[]
      pending: string[] | null
      snapReference: Vec2 | null
    } & GestureSnap)

type Out = Transition<ClickMoveState | Idle>

function moveDraftOf(state: { s: string }): TranslationDraft | null {
  if (!isMovingState(state)) return null
  const { dx, dy } = moveDelta(state, state.current)
  const { ids, pending } = state
  return pending ? { ids, dx, dy, selection: pending } : { ids, dx, dy }
}

export function moveGestureOf(state: { s: string }): ActiveGesture | null {
  const draft = moveDraftOf(state)
  return draft ? { kind: 'move', draft } : null
}

function moveDelta(st: Extract<ClickMoveState, { s: 'moving' }>, end: PointerInfo) {
  const reference = effectiveSnap(st) ? st.snapReference : null
  return computeMoveDraft(st.origin.point, end.point, end.mods.shift, reference)
}

// The Move Set's Bbox, not the selection bbox: during select-and-move the
// selection is still the old one, and it can include locked shapes. Read with
// snapping off too, since holding G can turn it on.
function snapReferenceFor(read: Read, ids: readonly string[]): Vec2 | null {
  const shapes = read(activeIconAtom).shapes.filter((s) => ids.includes(s.id))
  const bbox = bboxOfMany(shapes)
  return bbox ? { x: bbox.x, y: bbox.y } : null
}

function isMovingState(state: { s: string }): state is Extract<ClickMoveState, { s: 'moving' }> {
  return state.s === 'moving'
}

export function startShapePress(ev: CanvasEvent & { type: 'down' }, id: string): ClickMoveState {
  const invertSnap = isInvertSnapHeld(ev.heldKeys)
  return { s: 'pressing-shape', origin: pointerInfo(ev), id, invertSnap }
}

function isShapeSelectable(read: Read, id: string): boolean {
  const shape = read(activeIconAtom).shapes.find((s) => s.id === id)
  return shape !== undefined && isSelectable(shape)
}

// The selection a press on `id` decides; null when the shape is already selected.
function pendingSelectionFor(read: Read, id: string, shift: boolean): string[] | null {
  const current = read(selectedIdsAtom)
  if (current.includes(id)) return null
  const ids = shift ? symmetricDifference(current, [id]) : [id]
  return normalizeSelection(ids, read(activeIconAtom))
}

function clickCommits(read: Read, id: string, shift: boolean): Commit[] {
  if (shift) return [commit(toggleSelectionCommand, id)]
  const current = read(selectedIdsAtom)
  if (current.length === 1 && current[0] === id) return []
  return [commit(selectShapesCommand, [id])]
}

function pendingStep(pending: string[] | null): Commit[] {
  return pending ? [commit(selectShapesCommand, pending)] : []
}

function reducePressing(
  st: Extract<ClickMoveState, { s: 'pressing-shape' }>,
  ev: CanvasEvent,
  read: Read,
): Out {
  const shift = st.origin.mods.shift
  return match(ev)
    .with({ type: 'drag-start' }, (e): Out => {
      if (!isShapeSelectable(read, st.id)) return stay(st)
      const pending = pendingSelectionFor(read, st.id, shift)
      const ids = (pending ?? read(selectedIdsAtom)).filter((id) => isShapeSelectable(read, id))
      if (ids.length === 0) return stay(st)
      return to({
        s: 'moving',
        origin: st.origin,
        current: pointerInfo(e),
        ids,
        pending,
        snapReference: snapReferenceFor(read, ids),
        snap: read(snapToPixelGridAtom),
        invertSnap: st.invertSnap,
      })
    })
    .with({ type: 'up' }, (e): Out => {
      if (e.wasDrag || !isShapeSelectable(read, st.id)) return to(IDLE)
      return to(IDLE, ...clickCommits(read, st.id, shift))
    })
    .with({ type: 'key-down' }, { type: 'key-up' }, (e): Out => to(withInvertSnapKey(st, e)))
    .with({ type: 'cancel' }, (): Out => {
      if (!isShapeSelectable(read, st.id)) return to(IDLE)
      return to(IDLE, ...pendingStep(pendingSelectionFor(read, st.id, shift)))
    })
    .otherwise(() => stay(st))
}

function reduceMoving(st: Extract<ClickMoveState, { s: 'moving' }>, ev: CanvasEvent): Out {
  return match(ev)
    .with({ type: 'drag' }, (e): Out => to({ ...st, current: pointerInfo(e) }))
    .with({ type: 'key-down' }, { type: 'key-up' }, (e): Out => to(withInvertSnapKey(st, e)))
    .with({ type: 'up' }, (e): Out => {
      const { dx, dy } = moveDelta(st, pointerInfo(e))
      const { ids, pending } = st
      if (pending)
        return to(IDLE, commit(selectAndMoveCommand, { ids, dx, dy, selection: pending }))
      if (dx === 0 && dy === 0) return to(IDLE)
      return to(IDLE, commit(moveSelectionCommand, { ids, dx, dy }))
    })
    .with({ type: 'cancel' }, (): Out => to(IDLE, ...pendingStep(st.pending)))
    .otherwise(() => stay(st))
}

export function reduceClickMove(state: ClickMoveState, ev: CanvasEvent, read: Read): Out {
  return match<ClickMoveState, Out>(state)
    .with({ s: 'pressing-shape' }, (st) => reducePressing(st, ev, read))
    .with({ s: 'moving' }, (st) => reduceMoving(st, ev))
    .exhaustive()
}
