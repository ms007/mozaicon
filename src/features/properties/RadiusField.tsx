import { useSetAtom } from 'jotai'
import type { ReactNode } from 'react'

import { NumberInput } from '@/components/NumberInput'
import { type FieldValue, MIXED } from '@/store/atoms/selection-geometry'

import { commitCornerRadiusFieldAtom, type CornerRadiusFieldKey } from './commitCornerRadiusField'
import {
  clearCornerRadiusPreviewAtom,
  previewCornerRadiusFieldAtom,
} from './previewCornerRadiusField'

type RadiusFieldProps = {
  fieldKey: CornerRadiusFieldKey
  label: string
  value: FieldValue
  icon: ReactNode
  suffix?: ReactNode
}

export function RadiusField({ fieldKey, label, value, icon, suffix }: RadiusFieldProps) {
  const commitField = useSetAtom(commitCornerRadiusFieldAtom)
  const previewField = useSetAtom(previewCornerRadiusFieldAtom)
  const clearPreview = useSetAtom(clearCornerRadiusPreviewAtom)

  return (
    <NumberInput
      data-slot="radius-field"
      className="min-w-0 flex-1"
      label={label}
      prefix={<span className="flex items-center">{icon}</span>}
      suffix={suffix}
      value={typeof value === 'number' ? value : undefined}
      placeholder={value === MIXED ? 'Mixed' : undefined}
      min={0}
      onStep={(next) => {
        previewField({ field: fieldKey, value: next })
      }}
      onPreviewEnd={clearPreview}
      onCommit={(next) => {
        commitField({ field: fieldKey, value: next })
      }}
    />
  )
}
