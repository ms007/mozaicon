// Our own text field in the form of beui's `input`, 2027-01-01.
//
// beui's field is 44px high and brings a label, an error line and a check mark,
// so we take its round shape and its focus and error rings and keep a plain
// `<input>`. See docs/ui-primitives.md.

import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

// The look of every text field. It goes on the input itself, or on a container
// whose direct child is a borderless input (NumberInput, SwatchInput).
// Only the border and the ring have a transition, never the text.
export const INPUT_SURFACE_CLASSES = cn(
  'h-8 rounded-full border border-border bg-input px-2.5 outline-none',
  'transition-[border-color,box-shadow]',
  'hover:border-border-hover',
  'field-focus:border-ring field-focus:ring-2 field-focus:ring-ring/40',
  // Forced colours drop the ring. This draws an outline there and nothing elsewhere.
  'field-focus:outline-hidden',
  'field-invalid:border-destructive field-invalid:ring-2 field-invalid:ring-destructive/25',
)
export const INPUT_TEXT_CLASSES = 'text-md text-foreground tabular-nums'
export const INPUT_DISABLED_CLASSES = 'pointer-events-none opacity-50'

const BASE_CLASSES = cn(
  INPUT_SURFACE_CLASSES,
  'w-full min-w-0 py-0',
  INPUT_TEXT_CLASSES,
  'placeholder:text-muted-foreground',
)

export function Input({ className, disabled, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      disabled={disabled}
      className={cn(BASE_CLASSES, disabled && INPUT_DISABLED_CLASSES, className)}
      {...props}
    />
  )
}
