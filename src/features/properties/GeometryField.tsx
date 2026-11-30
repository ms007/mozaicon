import { useAtomValue, useSetAtom } from 'jotai'

import { NumberInput } from '@/components/NumberInput'
import { selectionGeometryAtom } from '@/store/atoms/selection-geometry'

import { commitGeometryFieldAtom, type GeometryKey } from './commitGeometryField'
import { fieldValueProps } from './fieldValueProps'
import { clearGeometryPreviewAtom, previewGeometryFieldAtom } from './previewGeometryField'

type GeometryFieldProps = {
  fieldKey: GeometryKey
  label: string
}

export function GeometryField({ fieldKey, label }: GeometryFieldProps) {
  const geometry = useAtomValue(selectionGeometryAtom)
  const commitField = useSetAtom(commitGeometryFieldAtom)
  const previewField = useSetAtom(previewGeometryFieldAtom)
  const clearPreview = useSetAtom(clearGeometryPreviewAtom)

  const fieldValue = geometry?.[fieldKey]
  const isSize = fieldKey === 'width' || fieldKey === 'height'

  return (
    <NumberInput
      data-slot="geometry-field"
      className="min-w-0 flex-1"
      label={label}
      prefix={label}
      {...fieldValueProps(fieldValue)}
      min={isSize ? 0 : undefined}
      disabled={geometry == null}
      onStep={(value) => {
        previewField({ field: fieldKey, value })
      }}
      onPreviewEnd={clearPreview}
      onCommit={(value) => {
        commitField({ field: fieldKey, value })
      }}
    />
  )
}
