import { createStore } from 'jotai'
import { describe, expect, it } from 'vitest'

import { keyDown, keyUp } from '@/test/toolEvents'

import type { KeyEvent } from './activeTool'
import { clearHeldKeys, heldKeysAtom, trackHeldKey } from './heldKeys'

function setup() {
  const store = createStore()
  return {
    store,
    track: (...events: ReturnType<typeof keyDown>[]) => {
      for (const ev of events) trackHeldKey(store, ev as KeyEvent)
    },
    keys: () => store.get(heldKeysAtom).map((held) => held.key),
  }
}

const g = { code: 'KeyG' }

describe('heldKeys', () => {
  it('holds a key from its key-down to its key-up, auto-repeat included once', () => {
    const t = setup()
    t.track(keyDown('g', g), keyDown('g', { ...g, repeat: true }), keyDown('a', { code: 'KeyA' }))
    expect(t.keys()).toEqual(['g', 'a'])
    t.track(keyUp('g', g))
    expect(t.keys()).toEqual(['a'])
  })

  it('releases a key whose character changed while it was down', () => {
    const t = setup()
    t.track(keyDown('©', { ...g, mods: { alt: true } }), keyUp('g', g))
    expect(t.keys()).toEqual([])
  })

  it('a released Cmd drops every key, since macOS omits their key-ups', () => {
    const t = setup()
    t.track(keyDown('g', { ...g, mods: { meta: true } }), keyUp('Meta', { code: 'MetaLeft' }))
    expect(t.keys()).toEqual([])
  })

  it('clearHeldKeys drops every key', () => {
    const t = setup()
    t.track(keyDown('g', g))
    clearHeldKeys(t.store)
    expect(t.keys()).toEqual([])
  })
})
