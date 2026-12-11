import { atom } from 'jotai'

import { bboxOf } from '@/lib/svg/bbox'
import type { Shape } from '@/types/shapes'

import type { DisplayContribution, GestureAdapter } from './registry'

export const DRAFT_SHAPE_ID = '__draft__'

// TODO: no app code writes this since the dispatcher drives the Rect tool;
// store tests still use it as a freezing draft. Retire it with the docs review
// of spec #274 (ticket 10) once those tests use a tool's derived draft.
export const draftShapeAtom = atom<Shape | null>(null)

export function drawDisplayBbox(draft: Shape): DisplayContribution {
  return { kind: 'rect', value: bboxOf(draft) }
}

export const drawAdapter: GestureAdapter<Shape> = {
  name: 'draw',
  draftAtom: draftShapeAtom,
  displayBbox: drawDisplayBbox,
}
