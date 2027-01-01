import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Size(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M8.5 2H12v3.5M5.5 12H2V8.5M12 2 8 6M2 12l4-4" />
    </Icon>
  )
}
