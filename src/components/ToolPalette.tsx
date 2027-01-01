import type { ReactNode } from 'react'

import { ToggleGroup, ToggleGroupItem } from '@/components/primitives/ToggleGroup'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/primitives/Tooltip'
import { cn } from '@/lib/utils'

export type ToolOption = {
  value: string
  icon: ReactNode
  label: string
  shortcut?: string
}

export type ToolPaletteProps = {
  options: ToolOption[]
  value: string | null
  onChange: (value: string) => void
  onItemClick?: (value: string) => void
  'aria-label'?: string
  className?: string
}

export function ToolPalette({
  options,
  value,
  onChange,
  onItemClick,
  'aria-label': ariaLabel,
  className,
}: ToolPaletteProps) {
  return (
    <ToggleGroup
      values={options.map((option) => option.value)}
      value={value}
      onValueChange={onChange}
      aria-label={ariaLabel}
      className={cn('group/palette bg-card border-border w-fit border p-1.5', className)}
      markerClassName="bg-primary-muted group-has-[[data-state=on]:active]/palette:scale-[0.97]"
    >
      {options.map((option) => (
        <Tooltip key={option.value}>
          <TooltipTrigger asChild>
            {/* The Tooltip sets its own data-state, which would replace the one of the item. */}
            <div>
              <ToggleGroupItem
                onClick={() => onItemClick?.(option.value)}
                value={option.value}
                aria-label={option.label}
                className={cn(
                  'text-muted-foreground size-9 active:scale-[0.97]',
                  'data-[state=off]:hover:bg-accent data-[state=off]:hover:text-foreground',
                  'data-[state=on]:text-primary-subtle',
                )}
              >
                {option.icon}
              </ToggleGroupItem>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            {option.label}
            {option.shortcut ? ` (${option.shortcut})` : null}
          </TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  )
}
