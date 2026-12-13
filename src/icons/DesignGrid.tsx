import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export function DesignGrid(props: ComponentProps<typeof Icon>) {
  return (
    <Icon strokeWidth={1.3} {...props}>
      <rect x={2} y={2} width={10} height={10} rx={1.5} />
      <circle cx={7} cy={7} r={3.5} />
      <path d="M2 2l10 10M12 2 2 12" />
    </Icon>
  )
}
