import type { ReactNode } from 'react'

import { ToggleGroup, ToggleGroupItem } from '@/components/primitives/ToggleGroup'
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
  return (
    <ToggleGroup
      values={options.map((option) => option.value)}
      value={value}
      onValueChange={(next) => {
        onChange(next as T)
      }}
      aria-label={ariaLabel}
      className={cn(
        'bg-input border-border text-muted-foreground h-8 w-full border p-0.5',
        className,
      )}
      markerClassName="bg-background shadow-xs"
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="hover:text-foreground data-[state=on]:text-foreground text-md px-3 font-medium"
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
