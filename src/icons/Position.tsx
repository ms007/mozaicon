import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Position(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M7 1.5v11M1.5 7h11" />
      <path d="M5.5 3 7 1.5 8.5 3M5.5 11 7 12.5 8.5 11M3 5.5 1.5 7 3 8.5M11 5.5 12.5 7 11 8.5" />
    </Icon>
  )
}
