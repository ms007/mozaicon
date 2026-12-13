import { type Atom, atom } from 'jotai'

import type { JotaiStore } from '@/store/types'

import type { KeyEvent } from './activeTool'
import type { KeyInput } from './events'

const writableHeldKeysAtom = atom<readonly KeyInput[]>([])
writableHeldKeysAtom.debugLabel = 'heldKeys'

export const heldKeysAtom: Atom<readonly KeyInput[]> = atom((get) => get(writableHeldKeysAtom))

// The code stays the same when Shift or Option changes the key between down and up.
function isSameKey(a: KeyInput, b: KeyInput): boolean {
  return a.code !== '' && b.code !== ''
    ? a.code === b.code
    : a.key.toLowerCase() === b.key.toLowerCase()
}

export function trackHeldKey(store: JotaiStore, ev: KeyEvent): void {
  // macOS sends no key-up for keys released while Cmd is down.
  if (ev.type === 'key-up' && ev.key === 'Meta') {
    clearHeldKeys(store)
    return
  }
  const { key, code, mods } = ev
  const others = store.get(writableHeldKeysAtom).filter((held) => !isSameKey(held, ev))
  store.set(
    writableHeldKeysAtom,
    ev.type === 'key-down' ? [...others, { key, code, mods }] : others,
  )
}

export function clearHeldKeys(store: JotaiStore): void {
  store.set(writableHeldKeysAtom, [])
}
