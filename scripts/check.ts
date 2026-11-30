// The definition of done and the CI gate: typecheck, lint, format, unit and tooling tests.
// Usage: pnpm check [--report <path>]
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import {
  type Check,
  type CommandResult,
  type CommandRunner,
  formatResultLines,
  runChecks,
} from './check-runner'

const exec = (...args: string[]) => ({ command: 'pnpm', args: ['exec', ...args] })
const vitest = (project: string) => ({
  ...exec('vitest', 'run', `--project=${project}`),
  vitest: true,
})

const checks: Check[] = [
  { name: 'typecheck', ...exec('tsc', '-b', '--noEmit') },
  {
    name: 'lint',
    ...exec(
      'eslint',
      '.',
      '--max-warnings',
      '0',
      '--cache',
      '--cache-location',
      'node_modules/.cache/eslint/',
    ),
  },
  { name: 'format', ...exec('prettier', '--check', '.', '--cache') },
  { name: 'unit', ...vitest('unit') },
  // The Sandcastle runner and this script's own helpers.
  { name: 'tooling', ...vitest('tooling') },
]

type SpawnResult = Omit<CommandResult, 'vitestJson'>

const spawnCollect = (command: string, args: string[]) =>
  new Promise<SpawnResult>((resolve) => {
    const child = spawn(command, args, { env: process.env })
    let output = ''
    child.stdout.on('data', (d: Buffer) => (output += d.toString()))
    child.stderr.on('data', (d: Buffer) => (output += d.toString()))
    child.on('error', (e) => {
      resolve({ exitCode: 1, output: output + String(e) })
    })
    child.on('close', (code) => {
      resolve({ exitCode: code ?? 1, output })
    })
  })

const runCommand: CommandRunner = async (check) => {
  if (!check.vitest) return spawnCollect(check.command, check.args)
  const dir = await mkdtemp(path.join(tmpdir(), 'check-'))
  const jsonFile = path.join(dir, 'report.json')
  try {
    const result = await spawnCollect(check.command, [
      ...check.args,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${jsonFile}`,
    ])
    const vitestJson = await readFile(jsonFile, 'utf8').catch(() => undefined)
    return { ...result, vitestJson }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function main() {
  const reportFlag = process.argv.indexOf('--report')
  const reportPath = reportFlag === -1 ? undefined : process.argv[reportFlag + 1]
  if (reportFlag !== -1 && !reportPath) {
    console.error('--report needs a path')
    process.exit(2)
  }

  const report = await runChecks(checks, runCommand)
  for (const check of report.checks) {
    if (check.status === 'failed') console.log(`\n--- ${check.name} ---\n${check.output}`)
  }
  console.log('')
  for (const line of formatResultLines(report)) console.log(line)
  if (reportPath) await writeFile(reportPath, JSON.stringify(report, null, 2))
  process.exit(report.passed ? 0 : 1)
}

void main()
