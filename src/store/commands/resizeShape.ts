import { replaceShapes } from '@/lib/geometry/replaceShapes'
import type { Shape } from '@/types/shapes'

import { createCommand } from './createCommand'

export type ResizeShapePayload = Record<string, Shape>

export const resizeShapeCommand = createCommand<ResizeShapePayload>(
  'Resize shape',
  (icon, overrides) => ({ icon: replaceShapes(icon, overrides) }),
)
