import { createStore } from 'jotai'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { canUndoAtom } from './history'
import {
  FOLDED_SECTIONS_STORAGE_KEY,
  foldedSectionsAtom,
  openSectionAtom,
  SHRUNK_ISLANDS_STORAGE_KEY,
  shrunkIslandsAtom,
  toggleAllIslandsAtom,
  toggleIslandAtom,
  toggleSectionAtom,
} from './islands'

beforeEach(() => {
  localStorage.clear()
})

describe('islands state', () => {
  it('starts with every section open and both islands wide', () => {
    const store = createStore()
    expect(store.get(foldedSectionsAtom)).toEqual([])
    expect(store.get(shrunkIslandsAtom)).toEqual([])
  })

  it('folds a section and opens it again', () => {
    const store = createStore()
    store.set(toggleSectionAtom, 'layout')
    expect(store.get(foldedSectionsAtom)).toEqual(['layout'])
    store.set(toggleSectionAtom, 'layout')
    expect(store.get(foldedSectionsAtom)).toEqual([])
  })

  it('shrinks one island without the other', () => {
    const store = createStore()
    store.set(toggleIslandAtom, 'left')
    expect(store.get(shrunkIslandsAtom)).toEqual(['left'])
    store.set(toggleIslandAtom, 'left')
    expect(store.get(shrunkIslandsAtom)).toEqual([])
  })

  it('shrinks both islands while one is still wide, and widens both only from two strips', () => {
    const store = createStore()
    store.set(toggleIslandAtom, 'right')
    store.set(toggleAllIslandsAtom)
    expect(store.get(shrunkIslandsAtom)).toEqual(['left', 'right'])
    store.set(toggleAllIslandsAtom)
    expect(store.get(shrunkIslandsAtom)).toEqual([])
  })

  it('opens a section together with its island and leaves the rest alone', () => {
    const store = createStore()
    store.set(toggleAllIslandsAtom)
    store.set(toggleSectionAtom, 'position')
    store.set(toggleSectionAtom, 'layout')

    store.set(openSectionAtom, 'layout')

    expect(store.get(shrunkIslandsAtom)).toEqual(['left'])
    expect(store.get(foldedSectionsAtom)).toEqual(['position'])
  })

  it('creates no History Entry', () => {
    const store = createStore()
    store.set(toggleSectionAtom, 'layout')
    store.set(toggleAllIslandsAtom)
    expect(store.get(canUndoAtom)).toBe(false)
  })

  it('has the stored state from the first read after a reload', async () => {
    const before = createStore()
    before.set(toggleSectionAtom, 'layout')
    before.set(toggleIslandAtom, 'right')

    vi.resetModules()
    const reloaded = await import('./islands')
    const after = createStore()
    expect(after.get(reloaded.foldedSectionsAtom)).toEqual(['layout'])
    expect(after.get(reloaded.shrunkIslandsAtom)).toEqual(['right'])
  })

  it('ignores a stored value it does not know', async () => {
    localStorage.setItem(FOLDED_SECTIONS_STORAGE_KEY, '["gradient"]')
    localStorage.setItem(SHRUNK_ISLANDS_STORAGE_KEY, '"left"')

    vi.resetModules()
    const reloaded = await import('./islands')
    const store = createStore()
    expect(store.get(reloaded.foldedSectionsAtom)).toEqual([])
    expect(store.get(reloaded.shrunkIslandsAtom)).toEqual([])
  })
})
