import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Pointer(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M3 2.5 12.5 7 8 8.5 6 13z" />
    </Icon>
  )
}
