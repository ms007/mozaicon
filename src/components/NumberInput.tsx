import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useReducer,
  useRef,
} from 'react'
import { flushSync } from 'react-dom'

import {
  type ArrowKey,
  initNumberInputState,
  numberInputReducer,
} from '@/components/numberInputState'
import { INPUT_SURFACE_CLASSES, INPUT_TEXT_CLASSES } from '@/components/primitives/Input'
import { clamp, parseNumber, step as stepValue } from '@/lib/util/number'
import { cn } from '@/lib/utils'

export type EndStepRun = (outcome: 'commit' | 'revert') => void

export type NumberInputProps = {
  value?: number
  onCommit: (value: number) => void
  onStepRun?: () => EndStepRun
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

export function NumberInput({
  value,
  onCommit,
  onStepRun,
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
  const [state, dispatch] = useReducer(
    numberInputReducer,
    { value, precision },
    initNumberInputState,
  )
  const internalRef = useRef<HTMLInputElement>(null)
  const endRunRef = useRef<EndStepRun | null>(null)
  const inputElRef = externalRef ?? internalRef
  const id = useId()
  const labelId = `${id}-label`

  // Adopt the owner's value during render (not in an effect) so the field
  // never paints a stale buffer for one frame.
  const synced = numberInputReducer(state, { type: 'sync', value, precision, disabled })
  if (synced !== state) dispatch({ type: 'sync', value, precision, disabled })

  useEffect(() => {
    const endRun = endRunRef
    // removing a focused input fires no blur in React, so unmount ends the run
    return () => {
      endRun.current?.('commit')
      endRun.current = null
    }
  }, [])

  function endRun(outcome: 'commit' | 'revert') {
    const end = endRunRef.current
    endRunRef.current = null
    end?.(outcome)
  }

  // A finer step only makes sense if the field shows fractions: default it to
  // the smallest increment the display precision can represent (so an integer
  // field's Alt step is the base step, not a fractional no-op), else 0.1.
  const effectiveFineStep = fineStep ?? (precision != null ? 10 ** -precision : DEFAULT_FINE_STEP)

  function commitBuffer() {
    onPreviewEnd?.()
    const parsed = parseNumber(state.buffer)
    if (parsed == null) {
      dispatch({ type: 'restore', value, precision })
      return
    }
    const clamped = clamp(parsed, { min, max })
    dispatch({ type: 'commit', value: clamped, precision })
    // Compare against the value the buffer was anchored to, not the live prop —
    // an external value change while editing must not be re-committed as the
    // user's own edit. The commit re-anchors, so a repeat Enter is a no-op.
    if (clamped !== state.anchor.value) onCommit(clamped)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      commitBuffer()
      return
    }

    if (e.key === 'Escape') {
      e.preventDefault()
      endRun('revert')
      // the restored text must be in the DOM before select(), else React's
      // value write afterwards drops the selection
      flushSync(() => {
        dispatch({ type: 'escape', value, precision })
      })
      onPreviewEnd?.()
      inputElRef.current?.select()
      return
    }

    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      if (e.repeat && state.status === 'stepping' && state.ignoreRepeats) return
      const direction: 1 | -1 = e.key === 'ArrowUp' ? 1 : -1
      const current = endRunRef.current ? value : (parseNumber(state.buffer) ?? value)
      if (current == null) return
      const stepped = stepValue(current, {
        baseStep: step,
        direction,
        coarse: e.shiftKey,
        fine: e.altKey,
        fineStep: effectiveFineStep,
      })
      const clamped = clamp(stepped, { min, max })
      if (onStepRun) {
        endRunRef.current ??= onStepRun()
        dispatch({ type: 'step', value: clamped, precision, key: e.key, run: true })
        if (clamped !== value) onCommit(clamped)
        return
      }
      dispatch({ type: 'step', value: clamped, precision, key: e.key, run: false })
      if (onStep) onStep(clamped)
      else if (clamped !== value) onCommit(clamped)
    }
  }

  function handleKeyUp(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    const key: ArrowKey = e.key
    const next = numberInputReducer(state, { type: 'keyUp', key })
    dispatch({ type: 'keyUp', key })
    if (next.status !== 'stepping') endRun('commit')
  }

  function handleBlur() {
    endRun('commit')
    dispatch({ type: 'blur' })
    commitBuffer()
  }

  function handleFocus() {
    dispatch({ type: 'focus' })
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
        value={state.buffer}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          dispatch({ type: 'edit', buffer: e.target.value })
        }}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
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
