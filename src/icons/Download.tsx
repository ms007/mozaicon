import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Download(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M7 2v7M4.2 6.4 7 9.2l2.8-2.8M2.5 12h9" />
    </Icon>
  )
}
