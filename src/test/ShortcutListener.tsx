import { useStore } from 'jotai'
import { type ReactNode, useMemo } from 'react'

import { createCanvasBindings } from '@/features/canvas/bindings'
import { buildBindings, type ShortcutBinding } from '@/features/shortcuts/registry'
import { useGlobalShortcuts } from '@/features/shortcuts/useGlobalShortcuts'
import { createToolbarBindings } from '@/features/toolbar/bindings'

const NO_EXTRA: ShortcutBinding[] = []

// With children, the listener wraps them like App wraps the Artboard: React runs
// the children's effects first, so their window listeners register before this one.
export function ShortcutListener({
  extra = NO_EXTRA,
  children,
}: {
  extra?: ShortcutBinding[]
  children?: ReactNode
}) {
  const store = useStore()
  const bindings = useMemo(
    () =>
      buildBindings([...createCanvasBindings(store), ...createToolbarBindings(store), ...extra]),
    [store, extra],
  )
  useGlobalShortcuts(bindings)
  return children ?? null
}
