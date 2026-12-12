import { createStore } from 'jotai'
import { describe, expect, it, vi } from 'vitest'

describe('activeGestureAtom', () => {
  it('throws on read until a tool view is registered', async () => {
    vi.resetModules()
    const { activeGestureAtom } = await import('./activeGesture')
    expect(() => createStore().get(activeGestureAtom)).toThrow(/registerToolView/)
  })
})
