import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { createStore } from 'jotai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { canUndoAtom } from '@/store/atoms/history'
import { THEME_STORAGE_KEY, themeAtom } from '@/store/atoms/theme'

import { followTheme } from './followTheme'

const root = document.documentElement
const isDark = () => root.classList.contains('dark')

function fakeSystem(dark: boolean) {
  const query = Object.assign(new EventTarget(), { matches: dark })
  vi.stubGlobal('matchMedia', () => query)
  return {
    set(next: boolean) {
      query.matches = next
      query.dispatchEvent(new Event('change'))
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  root.className = ''
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('followTheme', () => {
  let stop: () => void

  afterEach(() => {
    stop()
  })

  it('follows the system by default, also while the app is open', () => {
    const system = fakeSystem(true)
    stop = followTheme(createStore())
    expect(isDark()).toBe(true)

    system.set(false)
    expect(isDark()).toBe(false)
  })

  it('applies a choice over the system and ignores later system changes', () => {
    const system = fakeSystem(true)
    const store = createStore()
    stop = followTheme(store)

    store.set(themeAtom, 'light')
    expect(isDark()).toBe(false)

    system.set(false)
    store.set(themeAtom, 'dark')
    expect(isDark()).toBe(true)
  })

  it('follows the system again after going back to System', () => {
    fakeSystem(true)
    const store = createStore()
    stop = followTheme(store)
    store.set(themeAtom, 'light')
    store.set(themeAtom, 'system')

    expect(isDark()).toBe(true)
  })

  it('keeps the choice for the next session', () => {
    fakeSystem(false)
    createStore().set(themeAtom, 'dark')

    stop = followTheme(createStore())
    expect(isDark()).toBe(true)
  })

  it('creates no history entry', () => {
    fakeSystem(false)
    const store = createStore()
    stop = followTheme(store)
    store.set(themeAtom, 'dark')

    expect(store.get(canUndoAtom)).toBe(false)
  })
})

describe('the theme script in index.html', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8')
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''

  const stored = {
    dark: '"dark"',
    light: '"light"',
    system: '"system"',
    nothing: null,
    'an unknown value': '"sepia"',
    'broken JSON': '{',
  }

  for (const [name, value] of Object.entries(stored)) {
    for (const systemDark of [true, false]) {
      it(`agrees with followTheme for ${name} on a ${systemDark ? 'dark' : 'light'} system`, () => {
        fakeSystem(systemDark)
        if (value !== null) localStorage.setItem(THEME_STORAGE_KEY, value)

        // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call -- runs the page's own script
        new Function(script)()
        const beforePaint = isDark()

        root.className = ''
        const stop = followTheme(createStore())
        stop()

        expect(beforePaint).toBe(isDark())
        expect(beforePaint).toBe(name === 'dark' || (name !== 'light' && systemDark))
      })
    }
  }
})
