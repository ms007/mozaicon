import { act, render, screen } from '@testing-library/react'
import { motion, MotionGlobalConfig } from 'motion/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { followReducedMotion } from './reducedMotion'

function fakeMediaQuery(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches })
  vi.stubGlobal('matchMedia', () => query)
  return {
    set(next: boolean) {
      query.matches = next
      query.dispatchEvent(new Event('change'))
    },
  }
}

const Box = ({ height }: { height: number }) => (
  <motion.div
    data-testid="box"
    initial={false}
    animate={{ height, opacity: height / 200 }}
    transition={{ duration: 10 }}
  />
)

async function resizeBox() {
  const { rerender } = render(<Box height={100} />)
  rerender(<Box height={200} />)
  await act(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  })
  return screen.getByTestId('box')
}

describe('followReducedMotion', () => {
  let stop: () => void

  afterEach(() => {
    stop()
    MotionGlobalConfig.skipAnimations = false
    vi.unstubAllGlobals()
  })

  it('makes a height and an opacity change immediate under reduced motion', async () => {
    fakeMediaQuery(true)
    stop = followReducedMotion()

    expect(await resizeBox()).toHaveStyle({ height: '200px', opacity: '1' })
  })

  it('leaves animations running without the preference', async () => {
    fakeMediaQuery(false)
    stop = followReducedMotion()

    expect(await resizeBox()).not.toHaveStyle({ height: '200px' })
  })

  it('follows the preference while the app is open', async () => {
    const preference = fakeMediaQuery(false)
    stop = followReducedMotion()
    preference.set(true)

    expect(await resizeBox()).toHaveStyle({ height: '200px', opacity: '1' })
  })
})
