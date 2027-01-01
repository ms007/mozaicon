import type { SelectionFill } from '@/store/atoms/selection-fill'
import { type FieldValue, MIXED } from '@/store/atoms/selection-geometry'
import type { SelectionStroke } from '@/store/atoms/selection-stroke'

import { formatSummary } from './formatSummary'

type PaintSummaryProps = {
  paint: NonNullable<SelectionFill | SelectionStroke>
  width?: FieldValue
}

export function PaintSummary({ paint, width }: PaintSummaryProps) {
  if (paint.presence === 'none') return 'None'
  if (paint.presence === 'some' || paint.color === MIXED || width === MIXED) return 'Mixed'
  return (
    <>
      <span
        aria-hidden="true"
        className="border-border size-3 shrink-0 rounded-full border"
        style={{ backgroundColor: paint.color }}
      />
      <span className="uppercase">{paint.color}</span>
      {width !== undefined && ` · ${formatSummary([width], { unit: 'px' })}`}
    </>
  )
}
