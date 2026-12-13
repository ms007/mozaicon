import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf-8')

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`${selector} block not found`)
  return css.slice(start, css.indexOf('\n}', start))
}

function token(scope: string, name: string): string | undefined {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(scope)?.[1].trim()
}

describe('Design Grid tokens', () => {
  const light = block(':root')
  const dark = block('.dark')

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
