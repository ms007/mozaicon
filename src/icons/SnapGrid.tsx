import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function SnapGrid(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M2 5h10M2 9h10M5 2v10M9 2v10" />
    </Icon>
  )
}
