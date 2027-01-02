import { ESLint } from 'eslint'
import tseslint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'

// Type information is off, so a snippet can be linted under a path that does not exist.
const eslint = new ESLint({
  overrideConfig: {
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { parserOptions: { project: false, projectService: false } },
  },
})

async function restrictions(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages
    .filter((m) => m.fatal === true || m.ruleId?.includes('no-restricted-') === true)
    .map((m) => m.message)
}

describe('I1: pointer handlers on the canvas', () => {
  it.each([
    '<g onPointerDown={f} />',
    '<g onPointerMoveCapture={f} />',
    '<g onLostPointerCapture={f} />',
    "el.addEventListener('pointerdown', f)",
  ])('rejects %s outside the dispatcher', async (code) => {
    expect(await restrictions('src/features/canvas/renderers/Probe.tsx', code)).toEqual([
      expect.stringContaining('I1'),
    ])
  })

  it('allows a pointer listener in the dispatcher', async () => {
    const code = "el.addEventListener('pointerdown', f)"
    expect(await restrictions('src/features/canvas/input/probe.ts', code)).toEqual([])
  })

  it('allows pointer props outside the canvas', async () => {
    const code = '<li onPointerEnter={f} />'
    expect(await restrictions('src/features/layers/Probe.tsx', code)).toEqual([])
  })
})

describe('I2: no stopped events on the canvas', () => {
  it.each(['src/features/canvas/Probe.tsx', 'src/features/canvas/input/probe.ts'])(
    'rejects stopPropagation and stopImmediatePropagation in %s',
    async (filePath) => {
      const code = 'e.stopPropagation(); e.nativeEvent.stopImmediatePropagation()'
      expect(await restrictions(filePath, code)).toEqual([
        expect.stringContaining('I2'),
        expect.stringContaining('I2'),
      ])
    },
  )

  it('allows stopPropagation outside the canvas', async () => {
    expect(await restrictions('src/components/Probe.tsx', 'e.stopPropagation()')).toEqual([])
  })
})

describe('I3: tool reducers are pure', () => {
  const TOOL = 'src/features/toolbar/tools/probe.ts'

  it.each([
    "import { getDefaultStore } from 'jotai'",
    "import { atomFamily } from 'jotai-family'",
    "import { useRef } from 'react'",
    "import { flushSync } from 'react-dom'",
    "import type { JotaiStore } from '@/store/types'",
    "import { sendToolEvent } from '@/features/canvas/input/applyTransition'",
    "import { switchTool } from '../../canvas/input/activeTool'",
    "import { rafScheduler } from '@/lib/svg/gestureSampler'",
    'document.body.focus()',
    'requestAnimationFrame(f)',
    'globalThis.document.body.focus()',
    'let drag = null',
    'export let drag = null',
    'const drags = new Map()',
    'export const drags = new WeakMap()',
  ])('rejects %s in a tool', async (code) => {
    expect(await restrictions(TOOL, code)).toEqual([expect.stringContaining('I3')])
  })

  it.each([
    "import type { Atom } from 'jotai'",
    "import { pointerInfo } from '@/features/canvas/input/events'",
    "import { selectedIdsAtom } from '@/store/atoms/selection'",
    "import { addShapeCommand } from '@/store/commands/addShape'",
    "const DIRECTIONS = new Map([['ArrowUp', 1]])",
    'function reduce() { let next = 1; next += 1; return next }',
  ])('allows %s in a tool', async (code) => {
    expect(await restrictions(TOOL, code)).toEqual([])
  })

  it('keeps the rules of the rest of src', async () => {
    const code = "import { Button } from '@/components/ui/button'; switch (a) {}"
    expect(await restrictions(TOOL, code)).toHaveLength(2)
  })

  it('leaves tool tests free to create a store', async () => {
    const code =
      "import { createStore } from 'jotai'; let store = createStore(); document.body.focus()"
    expect(await restrictions('src/features/toolbar/tools/probe.test.ts', code)).toEqual([])
  })
})

describe('I9: one keyboard router', () => {
  const LISTENER = "window.addEventListener('keydown', f); window.addEventListener('keyup', f)"

  it('allows the key listeners of the Keyboard Router', async () => {
    const router = 'src/features/shortcuts/useGlobalShortcuts.ts'
    expect(await restrictions(router, LISTENER)).toEqual([])
  })

  it('allows the key listeners of the overlay layers', async () => {
    const layers = 'src/components/primitives/overlay/probe.ts'
    expect(await restrictions(layers, LISTENER)).toEqual([])
  })

  it.each([
    'src/features/canvas/useNudgeKeyboard.ts',
    'src/features/canvas/input/probe.ts',
    'src/features/toolbar/tools/probe.ts',
    'src/features/shortcuts/probe.ts',
  ])('rejects key listeners in %s', async (filePath) => {
    expect((await restrictions(filePath, LISTENER)).filter((m) => m.includes('I9'))).toHaveLength(2)
  })
})

describe('motion stays out of the features', () => {
  const IMPORTS = "import { motion } from 'motion/react'; import { animate } from 'motion'"

  it.each(['src/features/canvas/renderers/Probe.tsx', 'src/features/layers/Probe.tsx'])(
    'rejects motion imports in %s',
    async (filePath) => {
      expect(await restrictions(filePath, IMPORTS)).toHaveLength(2)
    },
  )

  it('allows motion in components', async () => {
    expect(await restrictions('src/components/Probe.tsx', IMPORTS)).toEqual([])
  })

  it('keeps the ban on vendor imports in the features', async () => {
    const code = "import { Button } from '@/components/ui/beui/button-base'"
    expect(await restrictions('src/features/layers/Probe.tsx', code)).toHaveLength(1)
  })
})

describe('vendored beui files', () => {
  const BEUI = 'src/components/ui/beui/probe.tsx'
  const LISTENER = "window.addEventListener('keydown', f)"
  const LONG_FILE = 'f()\n'.repeat(301)

  async function tooLong(filePath: string) {
    const [result] = await eslint.lintText(LONG_FILE, { filePath })
    return result.messages.some((m) => m.ruleId === 'max-lines')
  }

  it('may listen for keys', async () => {
    expect(await restrictions(BEUI, LISTENER)).toEqual([])
  })

  it.each([
    'src/components/ui/probe.tsx',
    'src/components/primitives/Probe.tsx',
    'src/components/Probe.tsx',
  ])('leave the key listener ban in force in %s', async (filePath) => {
    expect(await restrictions(filePath, LISTENER)).toEqual([expect.stringContaining('I9')])
  })

  it('may exceed the file length limit, unlike the rest of ui/', async () => {
    expect(await tooLong(BEUI)).toBe(false)
    expect(await tooLong('src/components/ui/probe.tsx')).toBe(true)
  })

  it.each([
    '@typescript-eslint/array-type',
    '@typescript-eslint/no-confusing-void-expression',
    '@typescript-eslint/no-empty-function',
    '@typescript-eslint/no-empty-object-type',
    '@typescript-eslint/restrict-template-expressions',
    'react-hooks/refs',
  ])('are exempt from %s, unlike the rest of ui/', async (rule) => {
    const severity = async (filePath: string) => {
      const config = (await new ESLint().calculateConfigForFile(filePath)) as {
        rules: Record<string, [number]>
      }
      return config.rules[rule][0]
    }
    expect(await severity(BEUI)).toBe(0)
    expect(await severity('src/components/ui/probe.tsx')).toBe(2)
  })

  it('may not render raw HTML', async () => {
    const code = '<p dangerouslySetInnerHTML={{ __html: a }} />'
    expect(await restrictions(BEUI, code)).toHaveLength(1)
  })

  it('are imported only by the primitives layer', async () => {
    const code = "import { Collapsible } from '@/components/ui/beui/collapsible'"
    expect(await restrictions('src/features/layers/Probe.tsx', code)).toHaveLength(1)
    expect(await restrictions('src/components/primitives/Probe.tsx', code)).toEqual([])
  })
})
