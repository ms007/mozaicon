import type { createStore } from 'jotai'

import { themeAtom } from '@/store/atoms/theme'

export function followTheme(store: ReturnType<typeof createStore>): () => void {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => {
    const theme = store.get(themeAtom)
    const dark = theme === 'dark' || (theme === 'system' && systemDark.matches)
    document.documentElement.classList.toggle('dark', dark)
  }

  // Subscribe first: the atom reads localStorage when it mounts.
  const unsubscribe = store.sub(themeAtom, apply)
  systemDark.addEventListener('change', apply)
  apply()
  return () => {
    unsubscribe()
    systemDark.removeEventListener('change', apply)
  }
}
