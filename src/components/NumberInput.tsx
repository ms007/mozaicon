import { type KeyboardEvent, type ReactNode, type RefObject, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { INPUT_SURFACE_CLASSES, INPUT_TEXT_CLASSES } from '@/components/primitives/Input'
import { clamp, parseNumber, step as stepValue } from '@/lib/util/number'
import { cn } from '@/lib/utils'

export type NumberInputProps = {
  value?: number
  onCommit: (value: number) => void
  onStep?: (value: number) => void
  onPreviewEnd?: () => void
  label: string
  placeholder?: string
  prefix?: ReactNode
  suffix?: ReactNode
  step?: number
  fineStep?: number
  min?: number
  max?: number
  precision?: number
  className?: string
  disabled?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
  'data-slot'?: string
}

const DEFAULT_FINE_STEP = 0.1

function formatDisplay(value: number | undefined, precision?: number): string {
  if (value == null) return ''
  if (precision != null) return value.toFixed(precision)
  const s = String(value)
  // String() switches to scientific notation for |value| < 1e-6, which
  // parseNumber rejects — expand small magnitudes back to plain decimals so the
  // display always round-trips through commit instead of locking the field.
  if (s.includes('e') && Math.abs(value) < 1) {
    return value.toFixed(20).replace(/\.?0+$/, '')
  }
  return s
}

export function NumberInput({
  value,
  onCommit,
  onStep,
  onPreviewEnd,
  label,
  placeholder,
  prefix,
  suffix,
  step = 1,
  fineStep,
  min,
  max,
  precision,
  className,
  disabled = false,
  inputRef: externalRef,
  'data-slot': dataSlot = 'number-input',
}: NumberInputProps) {
  const [buffer, setBuffer] = useState(() => formatDisplay(value, precision))
  const [editing, setEditing] = useState(false)
  const [baseValue, setBaseValue] = useState(value)
  const [basePrecision, setBasePrecision] = useState(precision)
  const [syncWithOwner, setSyncWithOwner] = useState(false)
  const internalRef = useRef<HTMLInputElement>(null)
  const inputElRef = externalRef ?? internalRef
  const id = useId()
  const labelId = `${id}-label`

  // Re-seed the buffer from props only while the user isn't editing, so an
  // external value change can't clobber an in-progress edit — except right
  // after a commit or step, when the field must show what the owner stored.
  // An owner that stores a step (instead of previewing it) moves the anchor too.
  if (syncWithOwner) setSyncWithOwner(false)
  // browsers don't reliably fire blur when a focused input becomes disabled
  if (disabled && editing) setEditing(false)
  if ((value !== baseValue || precision !== basePrecision) && (!editing || syncWithOwner)) {
    setBaseValue(value)
    setBasePrecision(precision)
    setBuffer(formatDisplay(value, precision))
  }

  // A finer step only makes sense if the field shows fractions: default it to
  // the smallest increment the display precision can represent (so an integer
  // field's Alt step is the base step, not a fractional no-op), else 0.1.
  const effectiveFineStep = fineStep ?? (precision != null ? 10 ** -precision : DEFAULT_FINE_STEP)

  function anchorTo(next: number | undefined) {
    setBaseValue(next)
    setBasePrecision(precision)
  }

  function restoreFromValue() {
    setBuffer(formatDisplay(value, precision))
    anchorTo(value)
  }

  function commitBuffer() {
    onPreviewEnd?.()
    const parsed = parseNumber(buffer)
    if (parsed == null) {
      restoreFromValue()
      return
    }
    const clamped = clamp(parsed, { min, max })
    setBuffer(formatDisplay(clamped, precision))
    // Compare against the value the buffer was anchored to, not the live prop —
    // an external value change while editing must not be re-committed as the
    // user's own edit. Re-anchor so a repeat Enter is a no-op.
    if (clamped !== baseValue) {
      anchorTo(clamped)
      setSyncWithOwner(true)
      onCommit(clamped)
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitBuffer()
      return
    }

    if (e.key === 'Escape') {
      e.preventDefault()
      // the restored text must be in the DOM before select(), else React's
      // value write afterwards drops the selection
      flushSync(restoreFromValue)
      onPreviewEnd?.()
      inputElRef.current?.select()
      return
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const direction: 1 | -1 = e.key === 'ArrowUp' ? 1 : -1
      const current = parseNumber(buffer) ?? value
      if (current == null) return
      const stepped = stepValue(current, {
        baseStep: step,
        direction,
        coarse: e.shiftKey,
        fine: e.altKey,
        fineStep: effectiveFineStep,
      })
      const clamped = clamp(stepped, { min, max })
      setBuffer(formatDisplay(clamped, precision))
      setSyncWithOwner(true)
      onStep?.(clamped)
    }
  }

  function handleBlur() {
    setEditing(false)
    commitBuffer()
  }

  function handleFocus() {
    setEditing(true)
    inputElRef.current?.select()
  }

  return (
    <label
      data-slot={dataSlot}
      className={cn(
        INPUT_SURFACE_CLASSES,
        'flex items-center gap-1',
        'transition-colors',
        // Focus recipe mirrors primitives/Input's DS spec, surfaced from the
        // child input via focus-within / has-[:focus-visible].
        'focus-within:border-ring',
        'has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-solid',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <span id={labelId} className="sr-only">
        {label}
      </span>
      {prefix != null && (
        <span aria-hidden="true" className="text-muted-foreground text-md select-none">
          {prefix}
        </span>
      )}
      <input
        ref={inputElRef}
        type="text"
        inputMode="decimal"
        aria-labelledby={labelId}
        value={buffer}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          setBuffer(e.target.value)
        }}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={cn(
          'min-w-0 flex-1 border-0 bg-transparent p-0',
          INPUT_TEXT_CLASSES,
          'outline-none',
          'placeholder:text-muted-foreground placeholder:italic',
          'disabled:cursor-not-allowed',
        )}
      />
      {suffix != null && (
        <span aria-hidden="true" className="text-muted-foreground text-md select-none">
          {suffix}
        </span>
      )}
    </label>
  )
}
