import type { KeyInput } from '@/features/canvas/input/events'

import { invertSnapCapturesKey } from './invertSnap'
import { nudgeCapturesKey } from './nudgeFragment'

export function fragmentsCaptureKey(
  state: { s: string; invertSnap?: boolean },
  input: KeyInput,
): boolean {
  return nudgeCapturesKey(state, input) || invertSnapCapturesKey(state, input)
}
