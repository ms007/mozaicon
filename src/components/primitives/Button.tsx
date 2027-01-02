// Composition wrapper for the beui Button (Pattern 2, see docs/ui-primitives.md).
// beui brings the press animation and the round shape. The wrapper adds:
//   - our variants, sizes and colour tokens
//   - a focus ring, which beui leaves to the browser
//   - `pressed`, shown through `aria-pressed`. The styling reads that attribute,
//     so the look and the accessible state cannot differ.

import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { Button as UIButton } from '@/components/ui/beui/button-base'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  [
    'shrink-0 cursor-pointer gap-1 text-md whitespace-nowrap outline-none',
    'focus-visible:ring-2 focus-visible:ring-ring',
    'aria-pressed:bg-primary-muted aria-pressed:text-primary-subtle',
    'aria-pressed:hover:bg-primary/25 aria-pressed:active:bg-primary/35',
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default:
          'bg-secondary text-muted-foreground border-transparent hover:bg-accent hover:text-foreground hover:border-border-hover active:bg-track aria-pressed:border-primary',
        // The ring has the button's own colour, so a gap sets it apart.
        primary:
          'hover:bg-primary-hover active:brightness-90 ring-offset-card focus-visible:ring-offset-2',
        ghost: 'hover:bg-accent active:bg-track',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive-hover active:brightness-90 ring-offset-card focus-visible:ring-offset-2',
      },
      size: {
        default: 'h-8 px-3',
        lg: 'h-10 px-4',
        // pt-px: at 11px the system font sits about 1px too high in a 24px button.
        sm: 'h-6 px-2 pt-px text-sm',
        xs: "h-5 px-1.5 text-xs [&_svg:not([class*='size-'])]:size-3",
        icon: 'size-8 p-0',
        'icon-sm': 'size-6 p-0',
        'icon-xs': "size-5 p-0 [&_svg:not([class*='size-'])]:size-3",
      },
    },
  },
)

type ButtonVariantProps = VariantProps<typeof buttonVariants>

export type ButtonVariant = NonNullable<ButtonVariantProps['variant']>
export type ButtonSize = NonNullable<ButtonVariantProps['size']>

const BEUI_VARIANT = {
  default: 'secondary',
  primary: 'primary',
  ghost: 'ghost',
  destructive: 'primary',
} as const satisfies Record<ButtonVariant, string>

export type ButtonProps = Omit<
  ComponentProps<typeof UIButton>,
  'variant' | 'size' | 'pressScale' | 'ripple' | 'aria-pressed'
> & {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Toggle state. When defined, it sets `aria-pressed`, and `true` also gives the pressed look. */
  pressed?: boolean
}

export function Button({
  className,
  variant = 'default',
  size = 'default',
  pressed,
  ...props
}: ButtonProps) {
  return (
    <UIButton
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-pressed={pressed}
      variant={BEUI_VARIANT[variant]}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
