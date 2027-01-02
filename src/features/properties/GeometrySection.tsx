import { useAtomValue } from 'jotai'
import type { ReactNode } from 'react'

import { PanelSection } from '@/components/PanelSection'
import { selectionGeometryAtom } from '@/store/atoms/selection-geometry'

import type { GeometryKey } from './commitGeometryField'
import { formatSummary } from './formatSummary'
import { GeometryField } from './GeometryField'
import { PropertyRow } from './PropertyRow'

type GeometrySectionProps = {
  id: 'position' | 'layout'
  title: string
  icon: ReactNode
  fields: readonly { key: GeometryKey; label: string }[]
  separator: string
}

export function GeometrySection({ id, title, icon, fields, separator }: GeometrySectionProps) {
  const geometry = useAtomValue(selectionGeometryAtom)
  const summary =
    geometry &&
    formatSummary(
      fields.map(({ key }) => geometry[key]),
      { separator },
    )

  return (
    <PanelSection id={id} title={title} icon={icon} summary={summary}>
      <PropertyRow>
        <div className="flex gap-2">
          {fields.map(({ key, label }) => (
            <GeometryField key={key} fieldKey={key} label={label} />
          ))}
        </div>
      </PropertyRow>
    </PanelSection>
  )
}
