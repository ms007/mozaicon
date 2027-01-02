import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function PanelRight(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <rect x="1.8" y="2.3" width="10.4" height="9.4" rx="2" />
      <path d="M8.7 2.3v9.4" />
    </Icon>
  )
}
