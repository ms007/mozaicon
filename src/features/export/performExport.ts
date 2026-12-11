import { match } from 'ts-pattern'

import { toKebabSlug, toPascalComponentName } from '@/lib/naming'
import type { ExportTarget } from '@/store/atoms/export'
import type { Icon } from '@/types/shapes'

import { downloadBlob, downloadSvg, downloadTsx } from './download'
import { exportSvg, exportTsx } from './pipeline'
import { rasterize } from './rasterize'

const PNG_SCALES = { png1x: 1, png2x: 2, png4x: 4 } as const

function pngFilename(slug: string, scale: number): string {
  if (scale === 1) return `${slug}.png`
  return `${slug}@${String(scale)}x.png`
}

export async function performExport(doc: Icon, target: ExportTarget): Promise<void> {
  try {
    await match(target)
      .with('svg', async () => {
        const svg = await exportSvg(doc)
        downloadSvg(svg, `${toKebabSlug(doc.name)}.svg`)
      })
      .with('tsx', async () => {
        const componentName = toPascalComponentName(doc.name)
        downloadTsx(await exportTsx(doc, componentName), `${componentName}.tsx`)
      })
      .with('png1x', 'png2x', 'png4x', async (png) => {
        const scale = PNG_SCALES[png]
        const svg = await exportSvg(doc)
        const blob = await rasterize({ svgString: svg, viewBox: doc.viewBox, scale })
        downloadBlob(blob, pngFilename(toKebabSlug(doc.name), scale))
      })
      .exhaustive()
  } catch (err) {
    console.error('Export failed:', err)
  }
}
