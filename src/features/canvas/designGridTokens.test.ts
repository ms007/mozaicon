import { describe, expect, it } from 'vitest'

import { cssBlock } from '@/test/cssBlock'

function token(scope: string, name: string): string | undefined {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(scope)?.[1].trim()
}

describe('Design Grid tokens', () => {
  const light = cssBlock(':root')
  const dark = cssBlock('.dark')

  it.each([
    ['design-grid-padding', '#f2a7a7'],
    ['design-grid-path-boundary', '#e5484d'],
    ['design-grid-keyline-landscape', '#8b5cf6'],
    ['design-grid-keyline-portrait', '#f59e0b'],
    ['design-grid-keyline-square', '#10b981'],
    ['design-grid-keyline-circle', '#3b82f6'],
    ['design-grid-spacing-gauge', '#ec4899'],
  ])('--%s is the fixed colour %s, the same in both themes', (name, hex) => {
    expect(token(light, name)).toMatch(/^oklch\(/)
    expect(light).toMatch(new RegExp(`--${name}:[^\\n]*${hex}`))
    expect(token(dark, name)).toBeUndefined()
  })

  it('paints the Padding at 35 % in light mode and 15 % in dark mode', () => {
    expect(token(light, 'design-grid-padding-opacity')).toBe('0.35')
    expect(token(dark, 'design-grid-padding-opacity')).toBe('0.15')
  })
})
