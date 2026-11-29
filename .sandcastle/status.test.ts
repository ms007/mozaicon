// @vitest-environment node
import { describe, expect, it } from "vitest"
import { type Snapshot, duration, formatStatus, parseLogName, parseRunDir } from "./status"

const at = (time: string) => new Date(`2026-10-17T${time}`)

const snapshot = (overrides: Partial<Snapshot> = {}) =>
  ({
    specNumber: 16,
    logDir: ".sandcastle/logs/spec-16-2026-10-17T16-14-55-632Z",
    startedAt: at("16:14:55"),
    runnerPid: 4242,
    steps: [
      {
        ticket: 17,
        role: "implement",
        attempt: 1,
        startedAt: at("16:15:40"),
        lastWriteAt: at("16:19:40"),
      },
      {
        ticket: 17,
        role: "review",
        attempt: 1,
        startedAt: at("16:20:00"),
        lastWriteAt: at("16:20:37"),
      },
      {
        ticket: 18,
        role: "implement",
        attempt: 1,
        startedAt: at("16:24:53"),
        lastWriteAt: at("16:26:58"),
      },
    ],
    currentTail: ["Bash(pnpm exec tsc -b)"],
    containers: [
      { name: "sandcastle-51dd650c", status: "Up 3 minutes", agents: 1 },
    ],
    ...overrides,
  }) satisfies Snapshot

describe("parseLogName", () => {
  it("reads ticket, role and attempt", () => {
    expect(parseLogName("issue-18-review-2.log")).toEqual({
      ticket: 18,
      role: "review",
      attempt: 2,
    })
  })

  it("ignores other files", () => {
    expect(parseLogName("notes.txt")).toBeNull()
  })
})

describe("parseRunDir", () => {
  it("restores the start time from the directory name", () => {
    expect(parseRunDir("spec-16-2026-10-17T16-14-55-632Z")).toEqual({
      specNumber: 16,
      startedAt: new Date("2026-10-17T16:14:55.632Z"),
    })
  })

  it("ignores other directories", () => {
    expect(parseRunDir("spec-16")).toBeNull()
  })
})

describe("duration", () => {
  it("picks the two largest units", () => {
    expect(duration(7_000)).toBe("7s")
    expect(duration(125_000)).toBe("2m 05s")
    expect(duration(3_780_000)).toBe("1h 03m")
  })
})

describe("formatStatus", () => {
  const now = at("16:27:03")

  it("shows finished steps with their duration and the last one as running", () => {
    const text = formatStatus(snapshot(), now)
    expect(text).toContain("runner running (pid 4242)")
    expect(text).toMatch(/#17 implement 1\s+\d\d:\d\d:\d\d {2}4m 00s/)
    expect(text).toMatch(
      /#18 implement 1\s+\d\d:\d\d:\d\d {2}running for 2m 10s, last output 5s ago/
    )
    expect(text).toContain("Tail of issue-18-implement-1.log\n  Bash(pnpm exec tsc -b)")
  })

  it("warns when two agents share one sandbox", () => {
    const text = formatStatus(
      snapshot({ containers: [{ name: "sandcastle-a265", status: "Up 2 minutes", agents: 2 }] }),
      now
    )
    expect(text).toContain("! 2 agents share one sandbox")
  })

  it("points to the summary and flags leftovers once the runner is gone", () => {
    const text = formatStatus(snapshot({ runnerPid: null }), now)
    expect(text).toContain("runner not running")
    expect(text).toMatch(/#18 implement 1\s+\d\d:\d\d:\d\d {2}2m 05s/)
    expect(text).toContain("Its summary is the last comment on the spec issue")
    expect(text).toContain("! The runner is gone but containers are left")
  })

  it("says so before the first agent starts", () => {
    const text = formatStatus(snapshot({ steps: [], currentTail: [], containers: [] }), now)
    expect(text).toContain("No agent has started yet.")
    expect(text).toContain("Containers: none")
  })

  it("reports a Docker daemon it cannot reach", () => {
    expect(formatStatus(snapshot({ containers: null }), now)).toContain(
      "Containers: Docker not reachable"
    )
  })
})
