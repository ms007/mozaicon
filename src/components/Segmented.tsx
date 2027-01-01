// The global `prefers-reduced-motion` rule in `src/index.css` collapses the
// pill's transition duration to ~0ms without any per-component branch.

import type { ReactNode } from 'react'

import { ToggleGroup, ToggleGroupItem } from '@/components/primitives/ToggleGroup'
import { getPillStyle } from '@/components/segmented-pill'
import { cn } from '@/lib/utils'

export type SegmentedOption<T extends string = string> = {
  value: T
  label: ReactNode
}

export type SegmentedProps<T extends string = string> = {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  'aria-label'?: string
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  'aria-label': ariaLabel,
}: SegmentedProps<T>) {
  const activeIndex = options.findIndex((option) => option.value === value)
  const pillStyle = getPillStyle(activeIndex, options.length)

  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        // Radix fires "" when the user re-clicks the active segment. A
        // segmented control shouldn't allow deselection — swallow that case.
        if (next) onChange(next as T)
      }}
      onKeyDown={(e) => {
        // The arrows move the focus here. The Keyboard Router would also nudge the selected shapes.
        if (e.key.startsWith('Arrow')) e.stopPropagation()
      }}
      aria-label={ariaLabel}
      className={cn(
        'bg-secondary text-muted-foreground relative grid h-7 w-full auto-cols-fr grid-flow-col gap-0 rounded-md p-0.5',
        className,
      )}
    >
      <span
        aria-hidden
        data-slot="segmented-pill"
        className={cn(
          'bg-background text-foreground pointer-events-none absolute inset-y-0.5 rounded-sm shadow-xs',
          'transition-[left,width] duration-200 ease-out',
          activeIndex < 0 && 'opacity-0',
        )}
        style={pillStyle}
      />
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className={cn(
            'relative z-10 h-6 w-full min-w-0 cursor-pointer bg-transparent px-3 text-sm',
            'data-[state=on]:text-foreground data-[state=on]:bg-transparent',
          )}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
