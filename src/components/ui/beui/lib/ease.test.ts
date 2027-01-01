import { spring } from 'motion'
import { describe, expect, it } from 'vitest'

import * as ease from './ease'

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

// SPRING_GLIDE has no `type`, because upstream passes it to useSpring.
const transitions = Object.entries(ease).filter(
  ([name, value]) => name === 'SPRING_GLIDE' || (typeof value === 'object' && 'type' in value),
)

describe('beui springs', () => {
  it.each(transitions)('%s settles within 250ms', (_, transition) => {
    expect(msUntilSettled(transition as object)).toBeLessThanOrEqual(LIMIT_MS)
  })
})
