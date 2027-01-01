import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Chevron(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="m3.5 5.5 3.5 3.5 3.5-3.5" />
    </Icon>
  )
}
