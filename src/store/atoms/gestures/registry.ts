import type { Atom, Getter } from 'jotai'
import { atom } from 'jotai'
import { selectAtom } from 'jotai/utils'
import { match } from 'ts-pattern'

import { type Rect, rectEqual } from '@/lib/geometry/rect'
import { visibleSelectionBboxAtom } from '@/store/atoms/selection'

import { drawAdapter } from './draw'
import { drawToolAdapter } from './drawTool'
import { marqueeAdapter } from './marquee'
import { moveAdapter } from './move'
import { nudgeAdapter } from './nudge'
import { paintPreviewAdapter } from './paintPreview'
import { resizeAdapter } from './resize'

export type DisplayContribution =
  | { kind: 'rect'; value: Rect }
  | { kind: 'hide' }
  | { kind: 'passThrough' }

export type GestureAdapter<D = unknown> = {
  name: string
  draftAtom: Atom<D | null>
  displayBbox?: (draft: D, get: Getter) => DisplayContribution
  blocksCommands?: boolean
}

// Order encodes display-bbox precedence: the first active adapter wins.
// Marquee shows the live preview rect; Resize shows draft handles; Move
// translates the static bbox; Nudge translates via arrow keys; Draw shows
// the growing shape; DrawTool is the same draft derived from the drag tool's
// state; PaintPreview previews colour picks from the panel.
//
// Built on first read: tool drafts (marquee, drawTool) import their tool, whose
// commands import createCommand and this module, so an adapter binding may
// still be uninitialised while this module body runs.
let adapters: GestureAdapter[] | null = null

export function gestureRegistry(): readonly GestureAdapter[] {
  adapters ??= [
    marqueeAdapter,
    resizeAdapter,
    moveAdapter,
    nudgeAdapter,
    drawAdapter,
    drawToolAdapter,
    paintPreviewAdapter,
  ] as GestureAdapter[]
  return adapters
}

export const isAnyGestureActiveAtom = atom((get) =>
  gestureRegistry().some(
    (adapter) => adapter.blocksCommands !== false && get(adapter.draftAtom) !== null,
  ),
)

// "Is any gesture in progress at all", ignoring blocksCommands. A nudge refuses
// to start while even a non-blocking draft (an open Paint Preview) is live,
// which isAnyGestureActiveAtom deliberately excludes.
export const anyGestureDraftActiveAtom = atom((get) =>
  gestureRegistry().some((adapter) => get(adapter.draftAtom) !== null),
)

const rawDisplayedSelectionBboxFromRegistryAtom = atom((get) => {
  for (const adapter of gestureRegistry()) {
    const draft = get(adapter.draftAtom)
    if (draft == null) continue

    if (!adapter.displayBbox) return get(visibleSelectionBboxAtom)

    const contribution = adapter.displayBbox(draft, get)
    if (contribution.kind === 'passThrough') continue
    return match(contribution)
      .with({ kind: 'rect' }, ({ value }) => value)
      .with({ kind: 'hide' }, () => null)
      .exhaustive()
  }
  return get(visibleSelectionBboxAtom)
})

export const displayedSelectionBboxFromRegistryAtom = selectAtom(
  rawDisplayedSelectionBboxFromRegistryAtom,
  (bbox) => bbox,
  rectEqual,
)

// Test-only: swap the registry contents and return a restore callback.
// Keeps the cast that defeats `readonly` localised to one place.
export function setGestureRegistryForTest<D>(
  replacement: readonly GestureAdapter<D>[],
): () => void {
  const mutable = gestureRegistry() as GestureAdapter[]
  const original = mutable.slice()
  mutable.length = 0
  for (const a of replacement) mutable.push(a as GestureAdapter)
  return () => {
    mutable.length = 0
    for (const a of original) mutable.push(a)
  }
}
