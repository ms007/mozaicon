import { Island } from '@/components/Island'
import { ExportSection } from '@/features/export/ExportSection'
import { Position, Size } from '@/icons'

import { CornersSection } from './CornersSection'
import { FillSection } from './FillSection'
import { GeometrySection } from './GeometrySection'
import { StrokeSection } from './StrokeSection'

const POSITION_FIELDS = [
  { key: 'x', label: 'X' },
  { key: 'y', label: 'Y' },
] as const

const LAYOUT_FIELDS = [
  { key: 'width', label: 'W' },
  { key: 'height', label: 'H' },
] as const

export function PropertiesPanel() {
  return (
    <Island id="right" label="Properties" title="Properties">
      <GeometrySection
        id="position"
        title="Position"
        icon={<Position />}
        fields={POSITION_FIELDS}
        separator=", "
      />
      <GeometrySection
        id="layout"
        title="Layout"
        icon={<Size />}
        fields={LAYOUT_FIELDS}
        separator=" × "
        divided
      />
      <CornersSection />
      <FillSection />
      <StrokeSection />
      <ExportSection />
    </Island>
  )
}
