import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function ShrinkPanel(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M2 7h3.5M4 5.5 5.5 7 4 8.5M12 7H8.5M10 5.5 8.5 7 10 8.5" />
      <path d="M7 2v10" />
    </Icon>
  )
}
