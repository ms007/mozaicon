import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function Fill(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <path d="M7 1.8s4 4 4 6.7a4 4 0 0 1-8 0c0-2.7 4-6.7 4-6.7z" />
      <path d="M3.4 8.5h7.200" />
    </Icon>
  )
}
