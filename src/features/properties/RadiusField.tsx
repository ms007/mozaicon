import { useSetAtom } from 'jotai'
import type { ReactNode } from 'react'

import { NumberInput } from '@/components/NumberInput'
import { type FieldValue } from '@/store/atoms/selection-geometry'
import { beginLiveEditAtom } from '@/store/commands/liveEdit'

import { commitCornerRadiusFieldAtom, type CornerRadiusFieldKey } from './commitCornerRadiusField'
import { fieldValueProps } from './fieldValueProps'

type RadiusFieldProps = {
  fieldKey: CornerRadiusFieldKey
  label: string
  value: FieldValue
  icon?: ReactNode
  suffix?: ReactNode
}

export function RadiusField({ fieldKey, label, value, icon, suffix }: RadiusFieldProps) {
  const commitField = useSetAtom(commitCornerRadiusFieldAtom)
  const beginStepRun = useSetAtom(beginLiveEditAtom)

  return (
    <NumberInput
      data-slot="radius-field"
      className="min-w-0 flex-1"
      label={label}
      prefix={icon && <span className="flex items-center">{icon}</span>}
      suffix={suffix}
      {...fieldValueProps(value)}
      min={0}
      onStepRun={beginStepRun}
      onCommit={(next) => {
        commitField({ field: fieldKey, value: next })
      }}
    />
  )
}
