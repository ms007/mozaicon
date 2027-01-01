import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function StrokeWidth(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M2 3h10" strokeWidth={1} />
      <path d="M2 6.5h10" strokeWidth={1.8} />
      <path d="M2 10.8h10" strokeWidth={2.8} />
    </Icon>
  )
}
