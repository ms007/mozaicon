import { renameSync, writeFileSync } from "node:fs"
import type { RunSummary } from "./run-spec"

// The machine-readable status of a run, rewritten on every state change so a
// desktop widget can follow along without parsing logs or calling GitHub.
// Bump SCHEMA_VERSION on any change a reader would misread.
const SCHEMA_VERSION = 1

type TicketState =
  | "pending"
  | "active"
  | "landed"
  | "failed"
  | "skipped"
  | "notStarted"
  | "alreadyDone"

// The states the loop reports a ticket into. Pending and active follow from
// the run's start and its phase events.
type FinalTicketState = Exclude<TicketState, "pending" | "active">

type Phase = "setup" | "implementing" | "checks" | "reviewing" | "landing"

type RunResult = "finished" | "limit" | "error" | "aborted"

type StatusTicketSeed = {
  number: number
  title: string
}

export type StatusEvent =
  | {
      kind: "runStarted"
      spec: StatusTicketSeed
      tickets: StatusTicketSeed[]
      standalone: boolean
      maxAttempts: number
    }
  | { kind: "ticket"; ticket: number; state: FinalTicketState }
  // `attempt` is the loop's attempt, set for implementing and reviewing.
  | { kind: "phase"; ticket: number; phase: Exclude<Phase, "checks">; attempt?: number }
  // Reported by the agent adapter: the log file of the run that just started,
  // and the moment the host starts the check gate.
  | { kind: "agentLog"; path: string }
  | { kind: "checks" }
  | { kind: "runEnded"; result: RunResult; message?: string; summary?: RunSummary }

export type AgentProgress = Extract<StatusEvent, { kind: "agentLog" | "checks" }>

export type StatusSink = {
  emit: (event: StatusEvent) => void
}

type Repository = {
  owner: string
  name: string
}

type StatusTicket = StatusTicketSeed & { url: string; state: TicketState }

type ActiveTicket = {
  ticket: number
  phase: Phase
  attempt: number | null
  maxAttempts: number
  phaseStartedAt: string
  logPath: string | null
}

export type StatusSnapshot = {
  schemaVersion: typeof SCHEMA_VERSION
  seq: number
  updatedAt: string
  runner: { pid: number; startedAt: string }
  repository: string
  spec: (StatusTicketSeed & { url: string }) | null
  standalone: boolean
  maxAttempts: number
  tickets: StatusTicket[]
  active: ActiveTicket | null
  result: {
    kind: RunResult
    endedAt: string
    message?: string
    summary?: Omit<RunSummary, "subscriptionLimit"> & { notStarted: number[] }
  } | null
}

type SnapshotSeed = {
  repository: Repository
  pid: number
  startedAt: Date
}

const issueUrl = ({ owner, name }: Repository, number: number) =>
  `https://github.com/${owner}/${name}/issues/${number}`

export function initialSnapshot({ repository, pid, startedAt }: SnapshotSeed) {
  return {
    schemaVersion: SCHEMA_VERSION,
    seq: 0,
    updatedAt: startedAt.toISOString(),
    runner: { pid, startedAt: startedAt.toISOString() },
    repository: `${repository.owner}/${repository.name}`,
    spec: null,
    standalone: false,
    maxAttempts: 0,
    tickets: [],
    active: null,
    result: null,
  } satisfies StatusSnapshot
}

const repositoryOf = (snapshot: StatusSnapshot) => {
  const [owner = "", name = ""] = snapshot.repository.split("/")
  return { owner, name }
}

const withTicketState = (tickets: StatusTicket[], number: number, state: TicketState) =>
  tickets.map((t) => (t.number === number ? { ...t, state } : t))

const resultSummary = (summary: RunSummary) => {
  const { subscriptionLimit, ...rest } = summary
  return { ...rest, notStarted: subscriptionLimit?.notStarted ?? [] }
}

// Folds one event into the snapshot. Pure: the clock comes in as `now`.
export function applyStatusEvent(snapshot: StatusSnapshot, event: StatusEvent, now: Date) {
  const at = now.toISOString()
  const next: StatusSnapshot = { ...snapshot, seq: snapshot.seq + 1, updatedAt: at }

  switch (event.kind) {
    case "runStarted": {
      const repository = repositoryOf(snapshot)
      return {
        ...next,
        spec: { ...event.spec, url: issueUrl(repository, event.spec.number) },
        standalone: event.standalone,
        maxAttempts: event.maxAttempts,
        tickets: event.tickets.map((t) => ({
          ...t,
          url: issueUrl(repository, t.number),
          state: "pending" as const,
        })),
      }
    }
    case "ticket": {
      const active = snapshot.active?.ticket === event.ticket ? null : snapshot.active
      return {
        ...next,
        tickets: withTicketState(snapshot.tickets, event.ticket, event.state),
        active,
      }
    }
    case "phase": {
      const sameTicket = snapshot.active?.ticket === event.ticket
      return {
        ...next,
        tickets: withTicketState(snapshot.tickets, event.ticket, "active"),
        active: {
          ticket: event.ticket,
          phase: event.phase,
          attempt: event.attempt ?? (sameTicket ? (snapshot.active?.attempt ?? null) : null),
          maxAttempts: snapshot.maxAttempts,
          phaseStartedAt: at,
          logPath: null,
        },
      }
    }
    case "agentLog":
      return snapshot.active
        ? { ...next, active: { ...snapshot.active, logPath: event.path } }
        : next
    case "checks":
      return snapshot.active
        ? { ...next, active: { ...snapshot.active, phase: "checks" as const, phaseStartedAt: at } }
        : next
    case "runEnded": {
      // A ticket still running goes back to Todo, wherever the run stopped.
      const tickets = snapshot.tickets.map((t) =>
        t.state === "active" ? { ...t, state: "pending" as const } : t
      )
      return {
        ...next,
        tickets,
        active: null,
        result: {
          kind: event.result,
          endedAt: at,
          ...(event.message === undefined ? {} : { message: event.message }),
          ...(event.summary === undefined ? {} : { summary: resultSummary(event.summary) }),
        },
      }
    }
  }
}

type StatusFileOptions = SnapshotSeed & {
  path: string
  now?: () => Date
}

// Writes synchronously, so the signal handler can still record an abort right
// before the process exits. The rename makes every write atomic for readers.
// Nothing is written before the run has loaded its spec: a reader has nothing
// to show until then.
export function createStatusFile({ path, now = () => new Date(), ...seed }: StatusFileOptions) {
  let snapshot: StatusSnapshot = initialSnapshot(seed)
  const tmp = `${path}.tmp`

  return {
    emit: (event) => {
      snapshot = applyStatusEvent(snapshot, event, now())
      if (snapshot.spec === null) return
      writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`)
      renameSync(tmp, path)
    },
  } satisfies StatusSink
}
