import { useAtomValue, useSetAtom } from 'jotai'

import { NumberInput } from '@/components/NumberInput'
import { MIXED } from '@/store/atoms/selection-geometry'
import { selectionStrokeAtom } from '@/store/atoms/selection-stroke'

import { commitStrokeWidthAtom } from './commitStrokeWidth'
import { clearStrokePreviewAtom, previewStrokeWidthAtom } from './previewStrokeWidth'

export function StrokeWidthField() {
  const stroke = useAtomValue(selectionStrokeAtom)
  const commitWidth = useSetAtom(commitStrokeWidthAtom)
  const previewWidth = useSetAtom(previewStrokeWidthAtom)
  const clearPreview = useSetAtom(clearStrokePreviewAtom)

  const fieldValue = stroke?.width

  return (
    <NumberInput
      data-slot="stroke-width-field"
      className="min-w-0 flex-1"
      label="Stroke width"
      prefix="W"
      suffix="px"
      value={typeof fieldValue === 'number' ? fieldValue : undefined}
      placeholder={fieldValue === MIXED ? 'Mixed' : undefined}
      min={0}
      onStep={previewWidth}
      onPreviewEnd={clearPreview}
      onCommit={commitWidth}
    />
  )
}
