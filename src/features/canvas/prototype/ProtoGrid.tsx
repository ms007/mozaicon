// PROTOTYPE, throwaway. See designGridProto.ts.
import { useAtomValue } from 'jotai'

import { canvasSizeAtom } from '@/store/atoms/canvas'

import { configAtom, designGridOnAtom, type Line } from './designGridProto'

const N = 24
const positions = Array.from({ length: N + 1 }, (_, i) => i)
const gridPath = (at: number[]) =>
  at.map((p) => `M${String(p)} 0V${String(N)}M0 ${String(p)}H${String(N)}`).join('')

const FINE = gridPath(positions.filter((p) => p % 4 !== 0))
const MAJOR = gridPath(positions.filter((p) => p % 4 === 0))

export function ProtoGrid() {
  const config = useAtomValue(configAtom)
  const designGridOn = useAtomValue(designGridOnAtom)
  const px = N / useAtomValue(canvasSizeAtom)

  const line = ({ width, opacity }: Line) => ({ strokeWidth: width * px, opacity })
  const offset = config.halfPixelOffset ? px / 2 : 0
  const arm = (config.crossSize / 2) * px
  const crosses = positions
    .flatMap((x) =>
      positions.map(
        (y) =>
          `M${String(x - arm)} ${String(y)}h${String(2 * arm)}M${String(x)} ${String(y - arm)}v${String(2 * arm)}`,
      ),
    )
    .join('')

  return (
    <g className="text-foreground" pointerEvents="none" fill="none" stroke="currentColor">
      {designGridOn && (
        <path
          d="M0 0H24V24H0Z M1 1V23H23V1Z"
          fill="#f2a7a7"
          fillOpacity={config.paddingOpacity}
          fillRule="evenodd"
          stroke="none"
        />
      )}
      <g transform={`translate(${String(offset)} ${String(offset)})`}>
        {designGridOn ? (
          <>
            <path d={FINE} {...line(config.fine)} />
            <path d={MAJOR} {...line(config.major)} />
            <path d="M12 0V24M0 12H24M0 0L24 24M24 0L0 24" {...line(config.axes)} />
            <rect
              x={2}
              y={2}
              width={20}
              height={20}
              stroke="#e5484d"
              strokeDasharray="0.3 0.2"
              {...line(config.boundary)}
            />
            <g {...line(config.keylines)}>
              <rect x={2} y={5} width={20} height={14} rx={2} stroke="#8b5cf6" />
              <rect x={5} y={2} width={14} height={20} rx={2} stroke="#f59e0b" />
              <rect x={3} y={3} width={18} height={18} rx={2} stroke="#10b981" />
              <circle cx={12} cy={12} r={10} stroke="#3b82f6" />
            </g>
            <circle
              cx={12}
              cy={12}
              r={1}
              fill="#ec4899"
              fillOpacity={0.25}
              stroke="#ec4899"
              {...line(config.spacing)}
            />
          </>
        ) : config.pixelGridStyle === 'solid' ? (
          <path d={gridPath(positions)} {...line(config.solid)} />
        ) : (
          <path d={crosses} {...line(config.cross)} />
        )}
      </g>
    </g>
  )
}
