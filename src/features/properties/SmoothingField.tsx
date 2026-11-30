import { useAtomValue, useSetAtom } from 'jotai'

import { NumberInput } from '@/components/NumberInput'
import { selectionSmoothingAtom } from '@/store/atoms/selection-corner-style'
import { MIXED } from '@/store/atoms/selection-geometry'
import { setSmoothingCommand } from '@/store/commands/setSmoothing'

export function SmoothingField() {
  const smoothing = useAtomValue(selectionSmoothingAtom)
  const dispatch = useSetAtom(setSmoothingCommand)

  return (
    <NumberInput
      data-slot="smoothing-field"
      className="min-w-0"
      label="Smoothing"
      suffix="%"
      value={typeof smoothing === 'number' ? smoothing : undefined}
      placeholder={smoothing === MIXED ? 'Mixed' : undefined}
      min={0}
      max={100}
      onStep={dispatch}
      onCommit={dispatch}
    />
  )
}
