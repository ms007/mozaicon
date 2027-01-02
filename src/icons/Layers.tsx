import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Layers(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M7 1.8 12.2 4.6 7 7.4 1.8 4.6z" />
      <path d="M1.8 7.2 7 10l5.2-2.8M1.8 9.8 7 12.6l5.2-2.8" />
    </Icon>
  )
}
