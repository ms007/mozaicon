import { describe, expect, it } from 'vitest'

import { type Check, type CommandRunner, formatResultLines, runChecks } from './check-runner'

const checks: Check[] = [
  { name: 'lint', command: 'x', args: [] },
  { name: 'typecheck', command: 'y', args: [] },
  { name: 'unit', command: 'v', args: [], vitest: true },
]

const sampleVitestJson = JSON.stringify({
  numPassedTests: 7,
  testResults: [
    {
      name: '/repo/lib/a.test.ts',
      assertionResults: [
        { fullName: 'a works', status: 'passed', failureMessages: [] },
        { fullName: 'a breaks', status: 'failed', failureMessages: ['x'.repeat(1000)] },
      ],
    },
  ],
})

describe('runChecks', () => {
  it('runs every check even when the first fails', async () => {
    const seen: string[] = []
    const run: CommandRunner = (check) => {
      seen.push(check.name)
      return Promise.resolve({ exitCode: check.name === 'lint' ? 1 : 0, output: '' })
    }
    const report = await runChecks(checks, run)
    expect(seen).toEqual(['lint', 'typecheck', 'unit'])
    expect(report.passed).toBe(false)
  })

  it('starts every check before the first one finishes', async () => {
    const started: string[] = []
    const finish: (() => void)[] = []
    const run: CommandRunner = (check) => {
      started.push(check.name)
      return new Promise((resolve) =>
        finish.push(() => {
          resolve({ exitCode: 0, output: '' })
        }),
      )
    }
    const report = runChecks(checks, run)
    await Promise.resolve()
    expect(started).toEqual(['lint', 'typecheck', 'unit'])
    finish.forEach((done) => {
      done()
    })
    await report
  })

  it('keeps the check order in the report when checks finish out of order', async () => {
    const delays: Record<string, number> = { lint: 30, typecheck: 0, unit: 10 }
    const run: CommandRunner = (check) =>
      new Promise((resolve) =>
        setTimeout(() => {
          resolve({ exitCode: 0, output: check.name })
        }, delays[check.name]),
      )
    const report = await runChecks(checks, run)
    expect(report.checks.map((c) => c.name)).toEqual(['lint', 'typecheck', 'unit'])
  })

  it('passes only when all checks pass', async () => {
    const report = await runChecks(checks, () => Promise.resolve({ exitCode: 0, output: 'ok' }))
    expect(report.passed).toBe(true)
  })

  it('reports name, status and output per check', async () => {
    const report = await runChecks(checks.slice(0, 2), (c) =>
      Promise.resolve(
        c.name === 'lint' ? { exitCode: 2, output: 'boom' } : { exitCode: 0, output: 'fine' },
      ),
    )
    expect(report.checks).toEqual([
      { name: 'lint', status: 'failed', output: 'boom' },
      { name: 'typecheck', status: 'passed', output: 'fine' },
    ])
  })

  it('parses passed count and failing tests from the vitest json report', async () => {
    const report = await runChecks(checks.slice(2), () =>
      Promise.resolve({ exitCode: 1, output: '', vitestJson: sampleVitestJson }),
    )
    expect(report.checks[0]).toMatchObject({
      passedTests: 7,
      failedTests: [{ file: '/repo/lib/a.test.ts', test: 'a breaks', error: 'x'.repeat(300) }],
    })
  })

  it('prints one result line per check', async () => {
    const report = await runChecks(checks.slice(0, 2), (c) =>
      Promise.resolve({ exitCode: c.name === 'lint' ? 1 : 0, output: '' }),
    )
    expect(formatResultLines(report)).toEqual(['FAIL lint', 'PASS typecheck'])
  })
})
