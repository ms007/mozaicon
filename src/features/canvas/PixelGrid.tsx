import { useAtomValue } from 'jotai'
import { selectAtom } from 'jotai/utils'

import { halfPixelShift } from '@/features/canvas/halfPixelShift'
import { viewBoxAtom, viewBoxScaleAtom } from '@/store/atoms/canvas'

const TESTID = 'pixel-grid'

const gridPathAtom = selectAtom(viewBoxAtom, ([minX, minY, width, height]) => {
  const maxX = minX + width
  const maxY = minY + height
  const segments: string[] = []
  for (let x = Math.ceil(minX); x <= maxX; x++) segments.push(['M', x, minY, 'V', maxY].join(' '))
  for (let y = Math.ceil(minY); y <= maxY; y++) segments.push(['M', minX, y, 'H', maxX].join(' '))
  return segments.join('')
})

export function PixelGrid() {
  const d = useAtomValue(gridPathAtom)
  const unitsPerPixel = 1 / useAtomValue(viewBoxScaleAtom)

  return (
    <g className="text-foreground/12" pointerEvents="none">
      <path
        data-testid={TESTID}
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={unitsPerPixel}
        transform={halfPixelShift(unitsPerPixel)}
      />
    </g>
  )
}
