import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Download(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M7 2v6.5M4.5 6 7 8.5 9.5 6" />
      <path d="M2 10v1a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1" />
    </Icon>
  )
}
