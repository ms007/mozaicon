import { useAtomValue } from 'jotai'

import { halfPixelShift } from '@/features/canvas/halfPixelShift'
import { viewBoxScaleAtom } from '@/store/atoms/canvas'

const SIZE = 24
const positions = Array.from({ length: SIZE + 1 }, (_, i) => i)

function gridPath(at: number[]): string {
  return at.map((p) => `M${String(p)} 0V${String(SIZE)}M0 ${String(p)}H${String(SIZE)}`).join('')
}

const FINE = gridPath(positions.filter((p) => p % 4 !== 0))
const MAJOR = gridPath(positions.filter((p) => p % 4 === 0))
const AXES = 'M12 0V24M0 12H24M0 0L24 24M24 0L0 24'
const PADDING = 'M0 0H24V24H0Z M1 1V23H23V1Z'

const KEYLINES = [
  {
    name: 'landscape',
    box: { x: 2, y: 5, width: 20, height: 14 },
    className: 'stroke-(--design-grid-keyline-landscape)',
  },
  {
    name: 'portrait',
    box: { x: 5, y: 2, width: 14, height: 20 },
    className: 'stroke-(--design-grid-keyline-portrait)',
  },
  {
    name: 'square',
    box: { x: 3, y: 3, width: 18, height: 18 },
    className: 'stroke-(--design-grid-keyline-square)',
  },
] as const

export function DesignGrid() {
  const px = 1 / useAtomValue(viewBoxScaleAtom)
  // Same half-pixel shift as the Pixel Grid; the Padding is a fill, so it stays on the unit edges.
  const transform = halfPixelShift(px)
  const hairline = { transform, strokeWidth: px }
  const keyline = { transform, strokeWidth: 1.5 * px }

  return (
    <g
      data-testid="design-grid"
      className="text-foreground"
      pointerEvents="none"
      fill="none"
      stroke="currentColor"
    >
      <path data-testid="design-grid-fine" d={FINE} strokeOpacity={0.25} {...hairline} />
      <path data-testid="design-grid-major" d={MAJOR} strokeOpacity={0.5} {...hairline} />
      <path
        data-testid="design-grid-padding"
        d={PADDING}
        fillRule="evenodd"
        stroke="none"
        className="fill-(--design-grid-padding) opacity-(--design-grid-padding-opacity)"
      />
      <rect
        data-testid="design-grid-path-boundary"
        x={2}
        y={2}
        width={20}
        height={20}
        strokeDasharray="0.3 0.2"
        className="stroke-(--design-grid-path-boundary)"
        {...keyline}
      />
      <path data-testid="design-grid-axes" d={AXES} strokeOpacity={0.5} {...hairline} />
      {KEYLINES.map(({ name, box, className }) => (
        <rect
          key={name}
          data-testid={`design-grid-keyline-${name}`}
          {...box}
          rx={2}
          className={className}
          {...keyline}
        />
      ))}
      <circle
        data-testid="design-grid-keyline-circle"
        cx={12}
        cy={12}
        r={10}
        className="stroke-(--design-grid-keyline-circle)"
        {...keyline}
      />
      <circle
        data-testid="design-grid-spacing-gauge"
        cx={12}
        cy={12}
        r={1}
        fillOpacity={0.25}
        className="fill-(--design-grid-spacing-gauge) stroke-(--design-grid-spacing-gauge)"
        {...hairline}
      />
    </g>
  )
}
