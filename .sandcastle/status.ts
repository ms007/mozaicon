// What a running or finished spec run is doing, read from its log directory,
// the process table and Docker. formatStatus is pure; show-status.ts gathers
// the snapshot.

type Role = "implement" | "review"

export type Step = {
  ticket: number
  role: Role
  attempt: number
  startedAt: Date
  lastWriteAt: Date
}

export type Container = {
  name: string
  status: string
  // claude processes inside the sandbox
  agents: number
}

export type Snapshot = {
  specNumber: number
  logDir: string
  startedAt: Date
  runnerPid: number | null
  steps: Step[]
  currentTail: string[]
  containers: Container[] | null
}

const LOG_NAME = /^issue-(\d+)-(implement|review)-(\d+)\.log$/
const RUN_DIR = /^spec-(\d+)-(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/

export function parseLogName(name: string) {
  const match = LOG_NAME.exec(name)
  if (!match) return null
  return { ticket: Number(match[1]), role: match[2] as Role, attempt: Number(match[3]) }
}

// main.ts names run directories spec-<n>-<ISO time with : and . replaced by ->.
export function parseRunDir(name: string) {
  const match = RUN_DIR.exec(name)
  if (!match) return null
  const [, spec, hour, minute, second, ms] = match
  return { specNumber: Number(spec), startedAt: new Date(`${hour}:${minute}:${second}.${ms}Z`) }
}

const pad = (n: number) => String(n).padStart(2, "0")

const clock = (date: Date) =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`

export function duration(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${pad(m)}m`
  if (m > 0) return `${m}m ${pad(s)}s`
  return `${s}s`
}

function formatStep(step: Step, running: boolean, now: Date) {
  const label = `#${step.ticket} ${step.role} ${step.attempt}`.padEnd(18)
  const start = clock(step.startedAt)
  if (!running)
    return `  ${label}${start}  ${duration(step.lastWriteAt.getTime() - step.startedAt.getTime())}`
  const elapsed = duration(now.getTime() - step.startedAt.getTime())
  const silent = duration(now.getTime() - step.lastWriteAt.getTime())
  return `  ${label}${start}  running for ${elapsed}, last output ${silent} ago`
}

function formatContainers(containers: Container[] | null, runnerAlive: boolean) {
  if (containers === null) return ["Containers: Docker not reachable"]
  if (containers.length === 0) return ["Containers: none"]
  const width = Math.max(...containers.map((c) => c.name.length))
  const lines = ["Containers"]
  for (const c of containers) {
    lines.push(`  ${c.name.padEnd(width)}  ${c.status}  agents: ${c.agents}`)
    if (c.agents > 1) {
      lines.push(`  ! ${c.agents} agents share one sandbox, a stopped attempt is still running`)
    }
  }
  if (!runnerAlive) {
    lines.push("  ! The runner is gone but containers are left. The next start removes them.")
  }
  return lines
}

export function formatStatus(snapshot: Snapshot, now: Date) {
  const runnerAlive = snapshot.runnerPid !== null
  const runner = runnerAlive ? `running (pid ${snapshot.runnerPid})` : "not running"
  const lines = [
    `Spec #${snapshot.specNumber}, started ${clock(snapshot.startedAt)} (${duration(now.getTime() - snapshot.startedAt.getTime())} ago), runner ${runner}`,
    `Logs: ${snapshot.logDir}`,
    "",
  ]

  if (snapshot.steps.length === 0) {
    lines.push(runnerAlive ? "No agent has started yet." : "No agent ran in this run.")
  } else {
    lines.push("Steps")
    snapshot.steps.forEach((step, i) => {
      const isLast = i === snapshot.steps.length - 1
      lines.push(formatStep(step, isLast && runnerAlive, now))
    })
    const last = snapshot.steps[snapshot.steps.length - 1]
    if (snapshot.currentTail.length > 0) {
      lines.push("", `Tail of issue-${last.ticket}-${last.role}-${last.attempt}.log`)
      lines.push(...snapshot.currentTail.map((line) => `  ${line}`))
    }
  }

  if (!runnerAlive) {
    lines.push("", "The run is over. Its summary is the last comment on the spec issue.")
  }

  lines.push("", ...formatContainers(snapshot.containers, runnerAlive))
  return lines.join("\n")
}
