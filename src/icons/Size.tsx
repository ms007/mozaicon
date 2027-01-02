import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Size(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M4 2v10M2.5 3.5 4 2l1.5 1.5M2.5 10.5 4 12l1.5-1.5" />
      <rect x="8" y="2" width="4" height="10" rx="1" />
    </Icon>
  )
}
