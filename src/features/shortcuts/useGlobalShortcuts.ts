import { useStore } from 'jotai'
import { useEffect } from 'react'

import { anyLayerOwnsEscape, anyLayerTrapsKeys } from '@/components/primitives/overlay/layers'
import { type KeyEvent, sendKeyToActiveTool } from '@/features/canvas/input/activeTool'
import type { Modifiers } from '@/features/canvas/input/events'
import { trackHeldKey } from '@/features/canvas/input/heldKeys'

import { isEditableTarget, isNavigationInControl, matches } from './match'
import type { ShortcutBinding } from './registry'

function modsOf(event: KeyboardEvent): Modifiers {
  return { shift: event.shiftKey, alt: event.altKey, meta: event.metaKey, ctrl: event.ctrlKey }
}

function runBinding(bindings: ShortcutBinding[], event: KeyboardEvent, inEditable: boolean): void {
  if (event.repeat) return
  for (const binding of bindings) {
    if (!matches(event, binding)) continue
    if (inEditable && !binding.bypassEditable) continue
    event.preventDefault()
    binding.run()
    return
  }
}

// The Keyboard Router (docs/tools.md § Keyboard Router), the only keydown/keyup
// listener. Must be called exactly once, at the top of the React tree.
export function useGlobalShortcuts(bindings: ShortcutBinding[]): void {
  const store = useStore()

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const ownedByLayer = event.key === 'Escape' ? anyLayerOwnsEscape(event) : anyLayerTrapsKeys()
      if (ownedByLayer || isNavigationInControl(event)) return
      const inEditable = isEditableTarget(event.target)
      if (!inEditable && event.key !== 'Escape') {
        const ev: KeyEvent = {
          type: 'key-down',
          key: event.key,
          code: event.code,
          mods: modsOf(event),
          repeat: event.repeat,
        }
        trackHeldKey(store, ev)
        if (sendKeyToActiveTool(store, ev)) {
          event.preventDefault()
          return
        }
      }
      runBinding(bindings, event, inEditable)
    }

    // A busy tool gets its key-up wherever the focus is, so a held-key gesture always ends.
    function handleKeyUp(event: KeyboardEvent) {
      const ev: KeyEvent = {
        type: 'key-up',
        key: event.key,
        code: event.code,
        mods: modsOf(event),
      }
      trackHeldKey(store, ev)
      sendKeyToActiveTool(store, ev)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [store, bindings])
}
