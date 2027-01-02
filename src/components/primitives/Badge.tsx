import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  [
    'inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-full px-2',
    'text-xs font-medium whitespace-nowrap',
    '[&>svg]:pointer-events-none [&>svg]:size-3',
  ],
  {
    variants: {
      variant: {
        default: 'bg-secondary text-muted-foreground',
        primary: 'bg-primary-muted text-primary-subtle',
        outline: 'border text-foreground',
      },
    },
  },
)

type BadgeVariantProps = VariantProps<typeof badgeVariants>

export type BadgeVariant = NonNullable<BadgeVariantProps['variant']>

export type BadgeProps = ComponentProps<'span'> & { variant?: BadgeVariant }

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}
