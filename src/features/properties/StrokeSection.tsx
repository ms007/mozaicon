import { useAtomValue, useSetAtom } from 'jotai'

import { PanelSection } from '@/components/PanelSection'
import { Button } from '@/components/primitives/Button'
import { Minus, Plus, StrokeWidth } from '@/icons'
import { colorSlotsAtom } from '@/store/atoms/colorSlots'
import { selectionStrokeAtom } from '@/store/atoms/selection-stroke'
import { addStrokeCommand } from '@/store/commands/addStroke'
import { removeStrokeCommand } from '@/store/commands/removeStroke'

import { PaintSummary } from './PaintSummary'
import { PropertyRow } from './PropertyRow'
import { StrokeColorControl } from './StrokeColorControl'
import { StrokeWidthField } from './StrokeWidthField'

export function StrokeSection() {
  const stroke = useAtomValue(selectionStrokeAtom)
  const slots = useAtomValue(colorSlotsAtom)
  const addStroke = useSetAtom(addStrokeCommand)
  const removeStroke = useSetAtom(removeStrokeCommand)

  if (!stroke) return null

  const hasStroke = stroke.presence !== 'none'

  const headerAction = !hasStroke ? (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Add stroke"
      onClick={() => {
        addStroke(slots.find((slot) => slot !== null) ?? undefined)
      }}
    >
      <Plus className="size-3.5" />
    </Button>
  ) : (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Remove stroke"
      onClick={() => {
        removeStroke(undefined)
      }}
    >
      <Minus className="size-3.5" />
    </Button>
  )

  return (
    <PanelSection
      id="stroke"
      title="Stroke"
      icon={<StrokeWidth />}
      summary={<PaintSummary paint={stroke} width={stroke.width} />}
      headerAction={headerAction}
    >
      {hasStroke && (
        <PropertyRow>
          <div className="grid grid-cols-2 gap-2">
            <StrokeColorControl />
            <StrokeWidthField />
          </div>
        </PropertyRow>
      )}
    </PanelSection>
  )
}
