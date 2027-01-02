import { screen, waitFor } from '@testing-library/react'

import type { AnimationFrames } from './artboard'

// The tooltip stays hidden until it has a position, which it computes in an animation frame.
export function findTooltip(frames: AnimationFrames): Promise<HTMLElement> {
  return waitFor(() => {
    frames.flush()
    return screen.getByRole('tooltip')
  })
}
