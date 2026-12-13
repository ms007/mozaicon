// PROTOTYPE, throwaway. See designGridProto.ts.
import { useAtom } from 'jotai'
import { useEffect, useState } from 'react'

import {
  type Config,
  configAtom,
  designGridOnAtom,
  variantAtom,
  type VariantKey,
  VARIANTS,
} from './designGridProto'

const KEYS = Object.keys(VARIANTS) as VariantKey[]
const LINES = [
  'fine',
  'major',
  'axes',
  'boundary',
  'keylines',
  'spacing',
  'cross',
  'solid',
] as const
const BUTTON = 'rounded border border-white/30 px-2 py-1 hover:bg-white/15'

function Range(props: {
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="flex items-center gap-1">
      <input
        type="range"
        aria-label={props.label}
        className="w-20"
        min={0}
        max={props.max}
        step={0.05}
        value={props.value}
        onChange={(e) => {
          props.onChange(Number(e.target.value))
        }}
        onMouseUp={(e) => {
          e.currentTarget.blur()
        }}
      />
      <span className="w-8 tabular-nums">{props.value.toFixed(2)}</span>
    </label>
  )
}

export function ProtoPanel() {
  const [variant, setVariant] = useAtom(variantAtom)
  const [config, setConfig] = useAtom(configAtom)
  const [designGridOn, setDesignGridOn] = useAtom(designGridOnAtom)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const pick = (step: number) => {
    const next = KEYS[(KEYS.indexOf(variant) + step + KEYS.length) % KEYS.length]
    setVariant(next)
    setConfig(VARIANTS[next].config)
    const url = new URL(window.location.href)
    url.searchParams.set('variant', next)
    window.history.replaceState(null, '', url)
  }
  const patch = (change: Partial<Config>) => {
    setConfig({ ...config, ...change })
  }

  return (
    <div className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 gap-4 rounded-xl bg-black p-3 text-xs text-white shadow-xl">
      <div className="flex w-56 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous variant"
            className={BUTTON}
            onClick={() => {
              pick(-1)
            }}
          >
            ←
          </button>
          <strong className="text-center">
            {variant} ({VARIANTS[variant].name})
          </strong>
          <button
            type="button"
            aria-label="Next variant"
            className={BUTTON}
            onClick={() => {
              pick(1)
            }}
          >
            →
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setDesignGridOn(!designGridOn)
            }}
          >
            Showing: {designGridOn ? 'Design Grid' : 'Pixel Grid'}
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setDark(!dark)
              patch({ paddingOpacity: dark ? 0.35 : 0.15 })
            }}
          >
            {dark ? 'Dark' : 'Light'}
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              patch({ canvasSize: config.canvasSize === 528 ? 512 : 528 })
            }}
          >
            Canvas {config.canvasSize}px
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              patch({ crossSize: config.crossSize === 7 ? 3 : config.crossSize + 2 })
            }}
          >
            Cross {config.crossSize}px
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setDesignGridOn(false)
              patch({ pixelGridStyle: config.pixelGridStyle === 'solid' ? 'crosses' : 'solid' })
            }}
          >
            Pixel Grid: {config.pixelGridStyle}
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              patch({ halfPixelOffset: !config.halfPixelOffset })
            }}
          >
            Half-pixel offset {config.halfPixelOffset ? 'on' : 'off'}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-[auto_auto_auto] items-center gap-x-3 gap-y-0.5">
        <span />
        <span>Width px</span>
        <span>Opacity</span>
        {LINES.map((key) => (
          <div key={key} className="contents">
            <span>{key}</span>
            <Range
              label={`${key} width`}
              max={2}
              value={config[key].width}
              onChange={(width) => {
                patch({ [key]: { ...config[key], width } })
              }}
            />
            <Range
              label={`${key} opacity`}
              max={1}
              value={config[key].opacity}
              onChange={(opacity) => {
                patch({ [key]: { ...config[key], opacity } })
              }}
            />
          </div>
        ))}
        <span>padding</span>
        <span />
        <Range
          label="padding opacity"
          max={1}
          value={config.paddingOpacity}
          onChange={(paddingOpacity) => {
            patch({ paddingOpacity })
          }}
        />
      </div>
    </div>
  )
}
