import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Minus(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M3 7h8" />
    </Icon>
  )
}
