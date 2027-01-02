import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { cssBlock } from '@/test/cssBlock'

const doc = readFileSync(resolve(__dirname, '../docs/design-tokens.md'), 'utf-8')

function tokensOf(selector: string): Map<string, string> {
  return new Map(
    [...cssBlock(selector).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  )
}

const light = tokensOf(':root')
const dark = tokensOf('.dark')

const rows = [
  ...doc.matchAll(
    /^\|[^|]*\| `(--[\w-]+)`[^\n]*\| `(oklch\([^`]+\))`\s*\| `(oklch\([^`]+\))`\s*\|$/gm,
  ),
].map(([, name, lightValue, darkValue]) => ({ name, lightValue, darkValue }))

describe('the color tables in docs/design-tokens.md', () => {
  it('cover the surfaces, the brand, the status colors and the borders', () => {
    expect(rows.map((row) => row.name)).toEqual(
      expect.arrayContaining(['--background', '--card', '--primary', '--success', '--border']),
    )
  })

  it.each(rows)('match src/index.css for $name', ({ name, lightValue, darkValue }) => {
    expect(light.get(name)).toBe(lightValue)
    expect(dark.get(name)).toBe(darkValue)
  })
})
