import { type Atom, atom } from 'jotai'

import type { Rect } from '@/lib/geometry/rect'
import type { Shape } from '@/types/shapes'

export type DisplayContribution =
  | { kind: 'rect'; value: Rect }
  | { kind: 'hide' }
  | { kind: 'passThrough' }

export type TranslationDraft = {
  ids: string[]
  dx: number
  dy: number
  selection?: string[]
}

export type ActiveGesture =
  | { kind: 'move'; draft: TranslationDraft }
  | { kind: 'nudge'; draft: TranslationDraft }
  | { kind: 'resize'; shapes: Record<string, Shape> }
  | { kind: 'draw'; shape: Shape }
  | { kind: 'marquee'; rect: Rect; previewIds: readonly string[]; additive: boolean }

export type ToolView = { gesture: ActiveGesture | null; hover: string | null }

// The store may not import features (ADR 0003): the active tool reaches it
// through a view the entry points register. Failing loudly beats a silent
// null gesture, which would disable the command freeze.
const unregisteredToolView: Atom<ToolView> = atom(() => {
  throw new Error(
    'No tool view registered: call registerToolView(toolViewAtom) in the entry point before reading the active gesture.',
  )
})

let toolView: Atom<ToolView> = unregisteredToolView

export function registerToolView(view: Atom<ToolView>): void {
  toolView = view
}

export const activeGestureAtom = atom((get) => get(toolView).gesture)
activeGestureAtom.debugLabel = 'activeGestureAtom'

export const activeToolHoverAtom = atom((get) => get(toolView).hover)
activeToolHoverAtom.debugLabel = 'activeToolHoverAtom'
