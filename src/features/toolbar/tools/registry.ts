import type { createStore } from 'jotai'

export type Modifiers = {
  shift: boolean
  alt: boolean
  meta: boolean
  ctrl: boolean
}

export type JotaiStore = ReturnType<typeof createStore>

export type ToolMode = 'oneShot' | 'sticky'
