import { spring } from 'motion'
import { describe, expect, it } from 'vitest'

import * as ease from './transitions'

// EASE_OUT is the one export that is a curve and not a transition.

const LIMIT_MS = 250

function msUntilSettled(transition: object) {
  const options = { ...transition, keyframes: [0, 100] }
  if ('duration' in options) options.duration = Number(options.duration) * 1000
  const generator = spring(options)
  let settled = 0
  for (let ms = 0; ms <= 2000; ms++) {
    if (Math.abs(generator.next(ms).value - 100) > 1) settled = ms + 1
  }
  return settled
}

const entries = Object.entries(ease)
const springs = entries.filter(
  ([name, value]) => name === 'SPRING_GLIDE' || (typeof value === 'object' && 'type' in value),
)
const tweens = entries.flatMap(([name, value]) =>
  'duration' in value ? [[name, value.duration] as const] : [],
)

describe('transitions', () => {
  it('cover every export', () => {
    expect(springs.length + tweens.length).toBe(entries.length - 1)
  })

  it.each(springs)('%s settles within 250ms', (_, transition) => {
    expect(msUntilSettled(transition as object)).toBeLessThanOrEqual(LIMIT_MS)
  })

  it.each(tweens)('%s takes at most 250ms', (_, duration) => {
    expect(duration * 1000).toBeLessThanOrEqual(LIMIT_MS)
  })
})
