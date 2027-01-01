// Composition wrapper for the beui Tooltip (Pattern 2, see docs/ui-primitives.md).
// It needs no provider. The wrapper puts the label on our popover colours.

import type { ComponentProps } from 'react'

import { TooltipContent as UITooltipContent } from '@/components/ui/beui/tooltip'
import { cn } from '@/lib/utils'

export { Tooltip, TooltipTrigger } from '@/components/ui/beui/tooltip'

export function TooltipContent({ className, ...props }: ComponentProps<typeof UITooltipContent>) {
  return (
    <UITooltipContent className={cn('bg-popover text-popover-foreground', className)} {...props} />
  )
}
