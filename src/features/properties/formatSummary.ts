import { formatDisplay } from '@/components/numberInputState'
import { type FieldValue, MIXED } from '@/store/atoms/selection-geometry'

export function formatSummary(
  values: readonly FieldValue[],
  { separator = '', unit = '' } = {},
): string {
  const numbers = values.filter((value) => value !== MIXED)
  if (numbers.length < values.length) return 'Mixed'
  return numbers.map((value) => formatDisplay(value)).join(separator) + unit
}
