import { bboxOf } from '@/lib/svg/bbox'
import type { Shape } from '@/types/shapes'

import type { DisplayContribution } from './activeGesture'

export const DRAFT_SHAPE_ID = '__draft__'

export function drawDisplayBbox(draft: Shape): DisplayContribution {
  return { kind: 'rect', value: bboxOf(draft) }
}
