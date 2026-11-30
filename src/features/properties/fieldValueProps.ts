import { type FieldValue, MIXED } from '@/store/atoms/selection-geometry'

export function fieldValueProps(fieldValue: FieldValue | null | undefined) {
  return {
    value: typeof fieldValue === 'number' ? fieldValue : undefined,
    placeholder: fieldValue === MIXED ? 'Mixed' : undefined,
  }
}
