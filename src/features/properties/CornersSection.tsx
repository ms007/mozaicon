import { useAtomValue, useSetAtom } from 'jotai'
import { useState } from 'react'

import { PanelSection } from '@/components/PanelSection'
import { Button } from '@/components/primitives/Button'
import { Slider } from '@/components/primitives/Slider'
import { Segmented } from '@/components/Segmented'
import {
  CornerBottomLeft,
  CornerBottomRight,
  CornersAll,
  CornerTopLeft,
  CornerTopRight,
} from '@/icons'
import {
  type SelectionCornerRadii,
  selectionCornerRadiiAtom,
} from '@/store/atoms/selection-corner-radii'
import {
  selectionCornerStyleAtom,
  selectionSmoothingAtom,
} from '@/store/atoms/selection-corner-style'
import { MIXED } from '@/store/atoms/selection-geometry'
import { setCornerStyleCommand } from '@/store/commands/setCornerStyle'
import { setSmoothingCommand } from '@/store/commands/setSmoothing'

import { formatSummary } from './formatSummary'
import { PropertyRow } from './PropertyRow'
import { RadiusField } from './RadiusField'
import { SmoothingField } from './SmoothingField'

function uniformValue(radii: SelectionCornerRadii) {
  const { tl, tr, br, bl } = radii
  if (tl === MIXED || tr === MIXED || br === MIXED || bl === MIXED) return MIXED
  if (tl === tr && tr === br && br === bl) return tl
  return MIXED
}

function hasAnyRadius(radii: SelectionCornerRadii): boolean {
  for (const key of ['tl', 'tr', 'br', 'bl'] as const) {
    const v = radii[key]
    if (v === MIXED) return true
    if (v > 0) return true
  }
  return false
}

const STYLE_OPTIONS = [
  { value: 'rounded', label: 'Rounded' },
  { value: 'smooth', label: 'Smooth' },
]

function SmoothingControls() {
  const smoothing = useAtomValue(selectionSmoothingAtom)
  const dispatch = useSetAtom(setSmoothingCommand)

  return (
    <PropertyRow className="mt-1.5">
      <div className="grid grid-cols-2 items-center gap-1.5">
        <Slider
          aria-label="Smoothing"
          min={0}
          max={100}
          step={1}
          value={[typeof smoothing === 'number' ? smoothing : 0]}
          onValueChange={(values) => {
            dispatch(values[0])
          }}
          className="min-w-0"
        />
        <SmoothingField />
      </div>
    </PropertyRow>
  )
}

export function CornersSection() {
  const radii = useAtomValue(selectionCornerRadiiAtom)
  const cornerStyle = useAtomValue(selectionCornerStyleAtom)
  const dispatchStyle = useSetAtom(setCornerStyleCommand)
  const [expanded, setExpanded] = useState(false)

  if (!radii.hasRects) return null

  const radiusGated = hasAnyRadius(radii)
  const styleMixed = cornerStyle === MIXED
  const segmentedValue = styleMixed ? '' : (cornerStyle ?? 'rounded')
  const showSmoothing = radiusGated && cornerStyle === 'smooth'

  return (
    <PanelSection
      id="corners"
      title="Corners"
      icon={<CornersAll />}
      summary={formatSummary([uniformValue(radii)], { unit: 'px' })}
      divided
    >
      {expanded ? (
        <PropertyRow
          gutter={
            <Button
              variant="ghost"
              size="icon"
              pressed={true}
              onClick={() => {
                setExpanded(false)
              }}
              aria-label="Collapse corner radius"
            >
              <CornersAll />
            </Button>
          }
        >
          <div className="grid grid-cols-2 gap-1.5">
            <RadiusField
              fieldKey="tl"
              label="Top Left"
              value={radii.tl}
              icon={<CornerTopLeft width={12} height={12} />}
            />
            <RadiusField
              fieldKey="tr"
              label="Top Right"
              value={radii.tr}
              icon={<CornerTopRight width={12} height={12} />}
            />
            <RadiusField
              fieldKey="bl"
              label="Bottom Left"
              value={radii.bl}
              icon={<CornerBottomLeft width={12} height={12} />}
            />
            <RadiusField
              fieldKey="br"
              label="Bottom Right"
              value={radii.br}
              icon={<CornerBottomRight width={12} height={12} />}
            />
          </div>
        </PropertyRow>
      ) : (
        <PropertyRow
          gutter={
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setExpanded(true)
              }}
              aria-label="Expand corner radius"
            >
              <CornersAll />
            </Button>
          }
        >
          <RadiusField
            fieldKey="uniform"
            label="Corner Radius"
            value={uniformValue(radii)}
            icon={<CornersAll width={12} height={12} />}
            suffix="px"
          />
        </PropertyRow>
      )}

      {radiusGated && (
        <PropertyRow className="mt-1.5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Segmented
              options={STYLE_OPTIONS}
              value={segmentedValue}
              onChange={(value) => {
                dispatchStyle(value as 'rounded' | 'smooth')
              }}
              aria-label="Corner style"
            />
            {styleMixed && <p className="text-muted-foreground text-xs italic">Mixed</p>}
          </div>
        </PropertyRow>
      )}

      {showSmoothing && <SmoothingControls />}
    </PanelSection>
  )
}
