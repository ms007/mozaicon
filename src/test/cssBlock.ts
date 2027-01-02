import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf-8')

// The declarations of a top-level rule in src/index.css, such as `:root` or `.dark`.
export function cssBlock(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`${selector} block not found`)
  return css.slice(start, css.indexOf('\n}', start))
}
