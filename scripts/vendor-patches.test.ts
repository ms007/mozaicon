import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '..')
const BEUI = 'src/components/ui/beui'

const patches = readdirSync(join(ROOT, BEUI), { recursive: true, encoding: 'utf-8' })
  .filter((file) => file.endsWith('.patch'))
  .map((file) => join(BEUI, file))

describe('patches of vendored beui files', () => {
  it('exist for the tooltip', () => {
    expect(patches).toContain(join(BEUI, 'tooltip.patch'))
  })

  // Whoever vendors a file again and forgets its patch fails here.
  it.each(patches)('%s is applied', (patch) => {
    expect(() =>
      execFileSync('git', ['apply', '--reverse', '--check', patch], { cwd: ROOT, stdio: 'pipe' }),
    ).not.toThrow()
  })
})
