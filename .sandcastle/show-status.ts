/* eslint-disable no-console */
import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { config } from "./config"
import { formatStatus, parseLogName, parseRunDir } from "./status"

const TAIL_LINES = 8
const TAIL_WIDTH = 160

const specArg = process.argv[2] === undefined ? null : Number(process.argv[2])
if (specArg !== null && (!Number.isInteger(specArg) || specArg <= 0)) {
  console.error("Usage: pnpm sandcastle:status [<spec-issue-number>]")
  process.exit(2)
}

const tryRun = (file: string, args: string[]) => {
  try {
    return execFileSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  } catch {
    return null
  }
}

function latestRun() {
  let dirs: string[]
  try {
    dirs = readdirSync(config.logDir)
  } catch {
    return null
  }
  const runs = dirs
    .map((name) => ({ name, run: parseRunDir(name) }))
    .filter((d) => d.run !== null && (specArg === null || d.run.specNumber === specArg))
    .sort((a, b) => b.run!.startedAt.getTime() - a.run!.startedAt.getTime())
  return runs[0] ?? null
}

function runnerPid(specNumber: number) {
  const table = tryRun("ps", ["-Ao", "pid=,args="]) ?? ""
  for (const line of table.split("\n")) {
    const match = /^\s*(\d+)\s+node\b.*\.sandcastle\/main\.ts (\d+)\b/.exec(line)
    if (match && Number(match[2]) === specNumber) return Number(match[1])
  }
  return null
}

// Sandcastle writes "--- Run started: <ISO time> ---" at the top of every log.
function readStep(dir: string, name: string) {
  const parsed = parseLogName(name)
  if (!parsed) return null
  const path = join(dir, name)
  const head = readFileSync(path, "utf8").slice(0, 200)
  const started = /--- Run started: (\S+) ---/.exec(head)
  const stats = statSync(path)
  return {
    ...parsed,
    startedAt: started ? new Date(started[1]) : stats.birthtime,
    lastWriteAt: stats.mtime,
  }
}

function tail(path: string) {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(-TAIL_LINES)
    .map((line) => (line.length > TAIL_WIDTH ? `${line.slice(0, TAIL_WIDTH - 1)}…` : line))
}

function containers() {
  const list = tryRun("docker", [
    "ps",
    "--all",
    "--filter",
    `network=${config.sandboxNetwork}`,
    "--format",
    "{{.Names}}\t{{.Status}}",
  ])
  if (list === null) return null
  return list
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [name, status] = line.split("\t")
      // The pattern stopAgents in agent.ts kills, minus the `sh -c` wrappers
      // Sandcastle starts each agent in.
      const ps = tryRun("docker", ["exec", name, "ps", "-eo", "args"]) ?? ""
      const agents = ps
        .split("\n")
        .filter((args) => args.includes("claude --print") && !/^(\/bin\/)?sh -c /.test(args))
      return { name, status, agents: agents.length }
    })
}

const run = latestRun()
if (!run) {
  console.log(
    specArg === null
      ? `No runs in ${config.logDir}.`
      : `No run of spec #${specArg} in ${config.logDir}.`
  )
  process.exit(0)
}

const { specNumber, startedAt } = run.run!
const logDir = join(config.logDir, run.name)
const steps = readdirSync(logDir)
  .map((name) => readStep(logDir, name))
  .filter((step) => step !== null)
  .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
const last = steps.at(-1)

console.log(
  formatStatus(
    {
      specNumber,
      logDir,
      startedAt,
      runnerPid: runnerPid(specNumber),
      steps,
      currentTail: last
        ? tail(join(logDir, `issue-${last.ticket}-${last.role}-${last.attempt}.log`))
        : [],
      containers: containers(),
    },
    new Date()
  )
)
