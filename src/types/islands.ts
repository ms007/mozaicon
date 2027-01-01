import { z } from 'zod'

export const islandIdSchema = z.enum(['left', 'right'])

export type IslandId = z.infer<typeof islandIdSchema>

export const sectionIdSchema = z.enum([
  'icons',
  'layers',
  'position',
  'layout',
  'corners',
  'fill',
  'stroke',
  'export',
])

export type SectionId = z.infer<typeof sectionIdSchema>

export const ISLAND_OF_SECTION: Record<SectionId, IslandId> = {
  icons: 'left',
  layers: 'left',
  position: 'right',
  layout: 'right',
  corners: 'right',
  fill: 'right',
  stroke: 'right',
  export: 'right',
}
