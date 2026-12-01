import { useAtomValue, useSetAtom } from 'jotai'

import { NumberInput } from '@/components/NumberInput'
import { selectionSmoothingAtom } from '@/store/atoms/selection-corner-style'
import { beginLiveEditAtom } from '@/store/commands/liveEdit'
import { setSmoothingCommand } from '@/store/commands/setSmoothing'

import { fieldValueProps } from './fieldValueProps'

export function SmoothingField() {
  const smoothing = useAtomValue(selectionSmoothingAtom)
  const dispatch = useSetAtom(setSmoothingCommand)
  const beginStepRun = useSetAtom(beginLiveEditAtom)

  return (
    <NumberInput
      data-slot="smoothing-field"
      className="min-w-0"
      label="Smoothing"
      suffix="%"
      {...fieldValueProps(smoothing)}
      min={0}
      max={100}
      onStepRun={beginStepRun}
      onCommit={dispatch}
    />
  )
}
