// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
  type StatusEvent,
  type StatusSnapshot,
  applyStatusEvent,
  createStatusFile,
  initialSnapshot,
} from "./run-status"

const at = (time: string) => new Date(`2026-11-01T${time}Z`)
const SEED = { repository: { owner: "ms007", name: "mozaicon" }, pid: 4242, startedAt: at("13:00:00") }

const START: StatusEvent = {
  kind: "runStarted",
  spec: { number: 60, title: "Admin lists" },
  tickets: [
    { number: 66, title: "Members" },
    { number: 67, title: "Filter" },
  ],
  standalone: false,
  maxAttempts: 3,
}

// Folds the events one second apart, starting at 13:00:01.
const fold = (...events: StatusEvent[]) =>
  events.reduce<StatusSnapshot>(
    (snapshot, event, i) =>
      applyStatusEvent(snapshot, event, new Date(at("13:00:01").getTime() + i * 1000)),
    initialSnapshot(SEED)
  )

describe("applyStatusEvent", () => {
  it("starts with every ticket pending and links the issues", () => {
    const snapshot = fold(START)

    expect(snapshot).toMatchObject({
      schemaVersion: 1,
      seq: 1,
      runner: { pid: 4242, startedAt: "2026-11-01T13:00:00.000Z" },
      repository: "ms007/mozaicon",
      spec: { number: 60, title: "Admin lists", url: "https://github.com/ms007/mozaicon/issues/60" },
      standalone: false,
      tickets: [
        {
          number: 66,
          title: "Members",
          url: "https://github.com/ms007/mozaicon/issues/66",
          state: "pending",
        },
        {
          number: 67,
          title: "Filter",
          url: "https://github.com/ms007/mozaicon/issues/67",
          state: "pending",
        },
      ],
      active: null,
      result: null,
    })
  })

  it("tracks the active ticket's phase, attempt and log", () => {
    const snapshot = fold(
      START,
      { kind: "phase", ticket: 66, phase: "setup" },
      { kind: "phase", ticket: 66, phase: "implementing", attempt: 2 },
      { kind: "agentLog", path: "/logs/issue-66-implement-2.log" }
    )

    expect(snapshot.tickets[0].state).toBe("active")
    expect(snapshot.active).toEqual({
      ticket: 66,
      phase: "implementing",
      attempt: 2,
      maxAttempts: 3,
      phaseStartedAt: "2026-11-01T13:00:03.000Z",
      logPath: "/logs/issue-66-implement-2.log",
    })
  })

  it("keeps attempt and log through the check gate, with a fresh phase start", () => {
    const snapshot = fold(
      START,
      { kind: "phase", ticket: 66, phase: "implementing", attempt: 1 },
      { kind: "agentLog", path: "/logs/a.log" },
      { kind: "checks" }
    )

    expect(snapshot.active).toMatchObject({
      phase: "checks",
      attempt: 1,
      logPath: "/logs/a.log",
      phaseStartedAt: "2026-11-01T13:00:04.000Z",
    })
  })

  it("keeps the attempt into landing but clears the log", () => {
    const snapshot = fold(
      START,
      { kind: "phase", ticket: 66, phase: "reviewing", attempt: 2 },
      { kind: "agentLog", path: "/logs/r.log" },
      { kind: "phase", ticket: 66, phase: "landing" }
    )

    expect(snapshot.active).toMatchObject({ phase: "landing", attempt: 2, logPath: null })
  })

  it("clears the active ticket once it reaches a final state", () => {
    const snapshot = fold(
      START,
      { kind: "phase", ticket: 66, phase: "implementing", attempt: 1 },
      { kind: "ticket", ticket: 66, state: "failed" },
      { kind: "ticket", ticket: 67, state: "skipped" }
    )

    expect(snapshot.tickets.map((t) => t.state)).toEqual(["failed", "skipped"])
    expect(snapshot.active).toBeNull()
  })

  it("ends the run, putting a ticket that was still running back to pending", () => {
    const snapshot = fold(
      START,
      { kind: "phase", ticket: 66, phase: "implementing", attempt: 1 },
      {
        kind: "runEnded",
        result: "limit",
        summary: {
          landed: [],
          alreadyDone: [],
          failed: [],
          skipped: [],
          subscriptionLimit: { ticket: 66, notStarted: [67] },
          rebaseNeeded: false,
        },
      }
    )

    expect(snapshot.tickets[0].state).toBe("pending")
    expect(snapshot.active).toBeNull()
    expect(snapshot.result).toEqual({
      kind: "limit",
      endedAt: "2026-11-01T13:00:03.000Z",
      summary: {
        landed: [],
        alreadyDone: [],
        failed: [],
        skipped: [],
        notStarted: [67],
        rebaseNeeded: false,
      },
    })
  })

  it("records an error message", () => {
    const snapshot = fold(START, { kind: "runEnded", result: "error", message: "boom" })

    expect(snapshot.result).toEqual({
      kind: "error",
      endedAt: "2026-11-01T13:00:02.000Z",
      message: "boom",
    })
  })

  it("counts every event in seq", () => {
    expect(fold(START, { kind: "checks" }, { kind: "checks" }).seq).toBe(3)
  })
})

describe("createStatusFile", () => {
  let dir = ""
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true })
  })

  const setup = () => {
    dir = mkdtempSync(join(tmpdir(), "run-status-"))
    const path = join(dir, "status.json")
    const status = createStatusFile({ ...SEED, path, now: () => at("13:05:00") })
    const read = () => JSON.parse(readFileSync(path, "utf8")) as StatusSnapshot
    return { path, status, read }
  }

  it("writes nothing before the run has loaded its spec", () => {
    const { status } = setup()

    status.emit({ kind: "runEnded", result: "error", message: "gh failed" })

    expect(readdirSync(dir)).toEqual([])
  })

  it("rewrites the file on every event and leaves no temp file behind", () => {
    const { status, read } = setup()

    status.emit(START)
    expect(read().tickets).toHaveLength(2)

    status.emit({ kind: "ticket", ticket: 66, state: "landed" })
    expect(read()).toMatchObject({ seq: 2, updatedAt: "2026-11-01T13:05:00.000Z" })
    expect(read().tickets[0].state).toBe("landed")
    expect(readdirSync(dir)).toEqual(["status.json"])
  })
})
