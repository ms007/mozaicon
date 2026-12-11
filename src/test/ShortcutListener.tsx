import { useStore } from 'jotai'
import { useMemo } from 'react'

import { createCanvasBindings } from '@/features/canvas/bindings'
import { buildBindings } from '@/features/shortcuts/registry'
import { useGlobalShortcuts } from '@/features/shortcuts/useGlobalShortcuts'
import { createToolbarBindings } from '@/features/toolbar/bindings'

export function ShortcutListener() {
  const store = useStore()
  const bindings = useMemo(
    () => buildBindings([...createCanvasBindings(store), ...createToolbarBindings(store)]),
    [store],
  )
  useGlobalShortcuts(bindings)
  return null
}
