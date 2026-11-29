import { z } from 'zod'

export type Check = {
  name: string
  command: string
  args: string[]
  vitest?: boolean
}

export type CommandResult = {
  exitCode: number
  output: string
  // Raw contents of Vitest's JSON reporter file, only for checks with `vitest: true`.
  vitestJson?: string
}

export type CommandRunner = (check: Check) => Promise<CommandResult>

const ERROR_START_LENGTH = 300

const vitestReportSchema = z.object({
  numPassedTests: z.number(),
  testResults: z.array(
    z.object({
      name: z.string(),
      assertionResults: z.array(
        z.object({
          fullName: z.string(),
          status: z.string(),
          failureMessages: z.array(z.string()).optional(),
        }),
      ),
    }),
  ),
})

// What `pnpm check --report <path>` writes. The Sandcastle adapter validates it at the boundary.
export const checkReportSchema = z.object({
  passed: z.boolean(),
  checks: z.array(
    z.object({
      name: z.string(),
      status: z.enum(['passed', 'failed']),
      output: z.string(),
      passedTests: z.number().optional(),
      failedTests: z
        .array(z.object({ file: z.string(), test: z.string(), error: z.string() }))
        .optional(),
    }),
  ),
})

export type Report = z.infer<typeof checkReportSchema>

export type CheckReport = Report['checks'][number]

function parseVitestReport(json: string) {
  const parsed = vitestReportSchema.safeParse(JSON.parse(json))
  if (!parsed.success) return undefined
  const failedTests = parsed.data.testResults.flatMap((file) =>
    file.assertionResults
      .filter((test) => test.status === 'failed')
      .map((test) => ({
        file: file.name,
        test: test.fullName,
        error: (test.failureMessages?.[0] ?? '').slice(0, ERROR_START_LENGTH),
      })),
  )
  return { passedTests: parsed.data.numPassedTests, failedTests }
}

function toVitestFields(json: string | undefined) {
  if (json === undefined) return {}
  try {
    return parseVitestReport(json) ?? {}
  } catch {
    return {}
  }
}

// All checks run at once, so the slowest one sets the duration.
export async function runChecks(checks: Check[], run: CommandRunner) {
  const results = await Promise.all(
    checks.map(async (check) => {
      const result = await run(check)
      return {
        name: check.name,
        status: result.exitCode === 0 ? 'passed' : 'failed',
        output: result.output,
        ...(check.vitest ? toVitestFields(result.vitestJson) : {}),
      } satisfies CheckReport
    }),
  )
  return { passed: results.every((r) => r.status === 'passed'), checks: results } satisfies Report
}

export function formatResultLines(report: Report) {
  return report.checks.map((c) => `${c.status === 'passed' ? 'PASS' : 'FAIL'} ${c.name}`)
}
