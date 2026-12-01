import { useAtomValue, useSetAtom } from 'jotai'

import { NumberInput } from '@/components/NumberInput'
import { selectionStrokeAtom } from '@/store/atoms/selection-stroke'
import { beginLiveEditAtom } from '@/store/commands/liveEdit'

import { commitStrokeWidthAtom } from './commitStrokeWidth'
import { fieldValueProps } from './fieldValueProps'

export function StrokeWidthField() {
  const stroke = useAtomValue(selectionStrokeAtom)
  const commitWidth = useSetAtom(commitStrokeWidthAtom)
  const beginStepRun = useSetAtom(beginLiveEditAtom)

  const fieldValue = stroke?.width

  return (
    <NumberInput
      data-slot="stroke-width-field"
      className="min-w-0 flex-1"
      label="Stroke width"
      prefix="W"
      suffix="px"
      {...fieldValueProps(fieldValue)}
      min={0}
      onStepRun={beginStepRun}
      onCommit={commitWidth}
    />
  )
}
