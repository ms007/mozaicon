// FORKED from beui: range-slider-inline, 2027-01-01.
//
// Upstream snaps to ten stops on release and with every key, and reports a press on the
// track only on release. Here every step can be reached, a press reports at once, and
// `onValueCommit` reports the value a change ends on. The stop markers are gone with the
// stops. The handle, its split around the text and the glide are upstream's.

import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { INPUT_DISABLED_CLASSES } from '@/components/primitives/Input'
import { SPRING_GLIDE, SPRING_PRESS } from '@/components/ui/beui/lib/ease'
import { useSlider } from '@/components/ui/beui/lib/hooks/use-slider'
import { capturePointer, releasePointer, TOUCH_GESTURE_CLASS } from '@/components/ui/beui/lib/touch'
import { clamp } from '@/lib/util/number'
import { cn } from '@/lib/utils'

const HANDLE_WIDTH = 4
const HANDLE_INSET = 8
const GRAB_RADIUS = 8
const TEXT_INSET = 16
// The handle splits over this distance at each edge of a text.
const SPLIT_DISTANCE = 6
const COARSE_FACTOR = 10

export type SliderProps = {
  /** Shown inside the track, and the accessible name. */
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  /** The text of the value, shown inside the track and announced. */
  format?: (value: number) => string
  disabled?: boolean
  /** Runs for every change, also while dragging. */
  onValueChange?: (value: number) => void
  /** Runs once at the end of a press or drag that reported a value, and after each key that did. */
  onValueCommit?: (value: number) => void
  className?: string
}

type Gesture = { pointerId: number; left: number; offset: number; changed: boolean }

export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  format = String,
  disabled = false,
  onValueChange,
  onValueCommit,
  className,
}: SliderProps) {
  const gesture = useRef<Gesture | null>(null)
  // The last value reported or received. Several moves can arrive before the next render.
  const latest = useRef<number | null>(value)
  useLayoutEffect(() => {
    latest.current = value
  })

  const {
    current,
    commit,
    focusRing,
    focusFromPointer,
    trackProps: { ref: trackRef },
    sliderProps,
  } = useSlider({
    value,
    min,
    max,
    step,
    disabled,
    'aria-label': label,
    formatValueText: format,
    onValueChange: (next) => {
      if (next === latest.current) return
      latest.current = next
      onValueChange?.(next)
      if (gesture.current) gesture.current.changed = true
      else onValueCommit?.(next)
    },
  })

  const labelRef = useRef<HTMLSpanElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const [widths, setWidths] = useState({ track: 0, label: 0, readout: 0 })
  const [dragging, setDragging] = useState(false)

  useLayoutEffect(() => {
    const elements = {
      track: trackRef.current,
      label: labelRef.current,
      readout: readoutRef.current,
    }
    const measure = () => {
      setWidths({
        track: elements.track?.offsetWidth ?? 0,
        label: elements.label?.offsetWidth ?? 0,
        readout: elements.readout?.offsetWidth ?? 0,
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of Object.values(elements)) if (element) observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [trackRef])

  const travelOf = (trackWidth: number) => Math.max(1, trackWidth - 2 * HANDLE_INSET - HANDLE_WIDTH)

  // A fraction and not pixels, so that a new track width moves the handle without a glide.
  const resting = max > min ? (current - min) / (max - min) : 0
  const position = useMotionValue(resting)
  const glideTo = useCallback(
    (target: number) => {
      animate(position, target, { type: 'spring', ...SPRING_GLIDE })
    },
    [position],
  )
  // While dragging, the pointer alone moves the handle. It settles on the value afterwards.
  useLayoutEffect(() => {
    if (!dragging && position.get() !== resting) glideTo(resting)
  }, [dragging, resting, position, glideTo])
  useEffect(
    () => () => {
      position.stop()
    },
    [position],
  )

  const handleX = useTransform(() => HANDLE_INSET + position.get() * travelOf(widths.track))
  const fillX = useTransform(() => handleX.get() + HANDLE_WIDTH + HANDLE_INSET - widths.track)
  const split = useTransform(() => {
    const x = handleX.get()
    const overlap = (start: number, width: number) =>
      clamp(Math.min(x + HANDLE_WIDTH - start, start + width - x) / SPLIT_DISTANCE, {
        min: 0,
        max: 1,
      })
    return Math.max(
      overlap(TEXT_INSET, widths.label),
      overlap(widths.track - TEXT_INSET - widths.readout, widths.readout),
    )
  })
  const stemOpacity = useTransform(() => 1 - split.get())
  const capTop = useTransform(() => -split.get())

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0 || gesture.current) return
    event.preventDefault()
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const pointerX = event.clientX - left
    const center = HANDLE_INSET + HANDLE_WIDTH / 2
    const distance = pointerX - center - position.get() * travelOf(width)
    const grabbed = Math.abs(distance) <= GRAB_RADIUS

    gesture.current = {
      pointerId: event.pointerId,
      left,
      offset: grabbed ? distance + center : center,
      changed: false,
    }
    setDragging(true)
    capturePointer(event.currentTarget, event.pointerId)
    focusFromPointer()
    position.stop()
    if (grabbed) return
    // The focus may have left a field that wrote a new value just now.
    latest.current = null
    const target = clamp((pointerX - center) / travelOf(width), { min: 0, max: 1 })
    glideTo(target)
    commit(min + target * (max - min))
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.pointerId !== event.pointerId || disabled) return
    const { width } = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - active.left - active.offset
    const target = clamp(x / travelOf(width), { min: 0, max: 1 })
    // Unlike `set`, this also ends the glide that a press on the track started.
    position.jump(target)
    commit(min + target * (max - min))
  }

  function endGesture(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.pointerId !== event.pointerId) return
    // Releasing the capture fires this handler again, so the gesture has to be over by then.
    gesture.current = null
    setDragging(false)
    releasePointer(event.currentTarget, event.pointerId)
    if (active.changed && latest.current !== null) onValueCommit?.(latest.current)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (disabled) return
    const direction = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
    if (event.shiftKey && direction !== undefined) {
      event.preventDefault()
      commit(current + direction * COARSE_FACTOR * step)
    } else {
      sliderProps.onKeyDown(event)
    }
    // The Keyboard Router would also nudge the selected shapes.
    if (event.defaultPrevented) event.stopPropagation()
  }

  return (
    <div
      ref={trackRef}
      data-slot="slider"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onLostPointerCapture={endGesture}
      className={cn(
        'group text-foreground bg-input relative h-8 w-full min-w-0 touch-none rounded-full',
        TOUCH_GESTURE_CLASS,
        disabled ? INPUT_DISABLED_CLASSES : 'cursor-grab active:cursor-grabbing',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
      >
        <motion.div
          data-slot="slider-fill"
          className="bg-foreground/15 absolute inset-0 rounded-full"
          style={{ x: fillX }}
        />
      </div>
      <div aria-hidden="true" className="text-md pointer-events-none">
        <span
          ref={labelRef}
          className="absolute top-1/2 left-4 max-w-1/2 -translate-y-1/2 truncate"
        >
          {label}
        </span>
        <span
          ref={readoutRef}
          className="absolute top-1/2 right-4 max-w-2/5 -translate-y-1/2 truncate tabular-nums"
        >
          {format(current)}
        </span>
      </div>
      <motion.div
        aria-hidden="true"
        data-slot="slider-handle"
        animate={{ scaleY: dragging ? 1.35 : 1 }}
        transition={SPRING_PRESS}
        className="text-primary pointer-events-none absolute top-2 left-0 h-4 w-1"
        style={{ x: handleX }}
      >
        <motion.span
          className="absolute top-0 size-1 rounded-full bg-current"
          style={{ y: capTop }}
        />
        <motion.span
          className="absolute inset-y-0 w-1 rounded-full bg-current"
          style={{ opacity: stemOpacity }}
        />
        <motion.span
          className="absolute bottom-0 size-1 rounded-full bg-current"
          style={{ y: split }}
        />
      </motion.div>
      <button
        type="button"
        {...sliderProps}
        onKeyDown={handleKeyDown}
        className={cn(
          'cursor-inherit absolute inset-0 touch-none rounded-full border border-transparent',
          'transition-[border-color,box-shadow] outline-none',
          'group-hover:border-border-hover',
          // Forced colours drop the ring. This draws an outline there and nothing elsewhere.
          focusRing &&
            'ring-ring border-transparent ring-2 outline-hidden group-hover:border-transparent',
        )}
      />
    </div>
  )
}
