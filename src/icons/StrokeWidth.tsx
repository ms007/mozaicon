import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function StrokeWidth(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M2 3h10" />
      <path d="M2 6.7h10" strokeWidth={2} />
      <path d="M2 11h10" strokeWidth={2.8} />
    </Icon>
  )
}
