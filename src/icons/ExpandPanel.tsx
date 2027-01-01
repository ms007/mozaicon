import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function ExpandPanel(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M5.5 7H2M3.5 5.5 2 7l1.5 1.5M8.5 7H12M10.5 5.5 12 7l-1.5 1.5" />
      <path d="M7 2v10" />
    </Icon>
  )
}
