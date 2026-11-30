// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { CheckReport } from "../scripts/check-runner"
import type { TamperFacts } from "./gate"
import {
  type Adapters,
  type BoardStatus,
  type ImplementerResult,
  type ReviewerResult,
  type Ticket,
  formatSummary,
  runSpec,
} from "./run-spec"
import type { AgentProgress, StatusEvent } from "./run-status"

type TicketSeed = {
  number: number
  state?: Ticket["state"]
  blockedBy?: number[]
}

type WorldOptions = {
  tickets: TicketSeed[]
  specState?: Ticket["state"]
  existingIntegrationTip?: string
  checkedOut?: Record<string, string[]>
  // Whether local main has commits the integration branch lacks.
  mainAhead?: boolean
  implement?: (ticket: Ticket, baseSha: string, attempt: number) => ImplementerResult
  // What the agent adapter reports during an implementer run, before its result.
  progress?: AgentProgress[]
  review?: (ticket: Ticket, attempt: number) => ReviewerResult
}

type VerdictSeed =
  | { decision: "approved"; notes?: string[] }
  | { decision: "rework"; findings: string[]; notes?: string[] }

// What the reviewer prints at the end of its run, verdict block last.
const reviewOutput = ({ notes = [], ...verdict }: VerdictSeed) => ({
  kind: "completed" as const,
  output: `Standards: fine.\nSpec: fine.\n<verdict>${JSON.stringify({ ...verdict, notes })}</verdict>\n`,
})

const check = (name: string, extra: Partial<CheckReport> = {}) =>
  ({ name, status: "passed", output: "", ...extra }) satisfies CheckReport

const GREEN_CHECKS = [
  check("lint"),
  check("typecheck"),
  check("format"),
  check("unit", { passedTests: 12 }),
]

const NO_TAMPER: TamperFacts = {
  changedProtectedFiles: [],
  suppressionsAtBase: null,
  suppressionsAtHead: null,
  packageJsonAtBase: null,
  packageJsonAtHead: null,
  addedDirectives: [],
}

type GateSeed = {
  checks?: CheckReport[]
  tamper?: Partial<TamperFacts>
}

// An implementer run that ended with the completion line, as the adapter reports it.
const completed = (headSha: string, { checks = GREEN_CHECKS, tamper = {} }: GateSeed = {}) =>
  ({
    kind: "completed",
    headSha,
    gate: {
      report: { passed: checks.every((c) => c.status === "passed"), checks },
      tamper: { ...NO_TAMPER, ...tamper },
    },
  }) satisfies ImplementerResult

const green = (headSha: string) => completed(headSha)

// The green checks with some of them replaced, matched by name.
const withChecks = (...replacements: CheckReport[]) =>
  GREEN_CHECKS.map((c) => replacements.find((r) => r.name === c.name) ?? c)

const failedLint = (output: string) => check("lint", { status: "failed", output })

const suppressions = (count: number, rule = "max-lines-per-function") =>
  JSON.stringify({ "app/a.tsx": { [rule]: { count } } })

const packageJson = (fields: Record<string, unknown> = {}) =>
  JSON.stringify(
    {
      name: "mozaicon",
      scripts: { check: "node --import tsx scripts/check.ts" },
      dependencies: { zod: "^4.3.6" },
      ...fields,
    },
    null,
    2
  )

const SPEC = 9
const INTEGRATION = "spec/9"
const MAIN_SHA = "main-sha"
const OPTIONS = { maxAttempts: 3 }

// In-memory stand-ins for GitHub, git and Sandcastle. They record what the loop did
// so tests assert on externally visible effects only.
function createWorld({
  tickets,
  specState = "open",
  existingIntegrationTip,
  checkedOut = {},
  mainAhead = false,
  implement,
  review,
  progress = [],
}: WorldOptions) {
  const refs = new Map<string, string>()
  if (existingIntegrationTip) refs.set(INTEGRATION, existingIntegrationTip)

  const closed: { number: number; comment: string }[] = []
  const discarded: string[] = []
  const fastForwards: { from: string; to: string }[] = []
  const implemented: {
    number: number
    branch: string
    baseSha: string
    findings: string[]
    previousFailure: string | null
  }[] = []
  const reviewed: { number: number; findings: string[] }[] = []
  const comments: { number: number; body: string }[] = []
  const labels: { number: number; label: string }[] = []
  const board: { number: number; status: BoardStatus }[] = []
  const assignments: { number: number; assigned: boolean }[] = []
  const closedSessions: number[] = []
  const statusEvents: StatusEvent[] = []

  const adapters: Adapters = {
    tracker: {
      loadSpec: async (number) => ({
        number,
        title: `Spec ${number}`,
        body: "spec body",
        state: specState,
        tickets: tickets.map((seed) => ({
          number: seed.number,
          title: `Ticket ${seed.number}`,
          body: `body ${seed.number}`,
          state: seed.state ?? "open",
          blockedBy: seed.blockedBy ?? [],
        })),
      }),
      closeTicket: async (number, comment) => {
        closed.push({ number, comment })
      },
      comment: async (number, body) => {
        comments.push({ number, body })
      },
      addLabel: async (number, label) => {
        labels.push({ number, label })
      },
      setStatus: async (number, status) => {
        board.push({ number, status })
      },
      assign: async (number) => {
        assignments.push({ number, assigned: true })
      },
      unassign: async (number) => {
        assignments.push({ number, assigned: false })
      },
      // Blockers outside the spec count as open, like any unrelated open issue.
      dependents: async (number) => {
        const isOpen = (n: number) =>
          !closed.some((c) => c.number === n) &&
          (tickets.find((t) => t.number === n)?.state ?? "open") === "open"
        return tickets
          .filter((t) => t.blockedBy?.includes(number))
          .map((t) => ({
            number: t.number,
            open: isOpen(t.number),
            openBlockers: (t.blockedBy ?? []).filter(isOpen).length,
          }))
      },
    },
    git: {
      worktreesWithBranch: async (branch) => checkedOut[branch] ?? [],
      isAncestor: async (ancestor, descendant) => {
        if (ancestor !== "main" || descendant !== INTEGRATION) {
          throw new Error(`unexpected ancestry check ${ancestor}..${descendant}`)
        }
        return !mainAhead
      },
      ensureIntegrationBranch: async (branch, from) => {
        if (!refs.has(branch)) refs.set(branch, from === "main" ? MAIN_SHA : "unknown")
        return refs.get(branch)!
      },
      discardBranch: async (branch) => {
        discarded.push(branch)
      },
      fastForward: async (branch, expectedSha, newSha) => {
        const actualSha = refs.get(branch)!
        if (actualSha !== expectedSha) return { kind: "moved", actualSha }
        refs.set(branch, newSha)
        fastForwards.push({ from: expectedSha, to: newSha })
        return { kind: "ok" }
      },
    },
    status: {
      emit: (event) => {
        statusEvents.push(event)
      },
    },
    agent: {
      openTicket: async ({ ticket, branch, baseSha, report }) => {
        let implementAttempt = 0
        let reviewAttempt = 0
        return {
          implement: async ({ findings, previousFailure }) => {
            implementAttempt += 1
            implemented.push({ number: ticket.number, branch, baseSha, findings, previousFailure })
            for (const p of progress) report(p)
            return implement?.(ticket, baseSha, implementAttempt) ?? green(`${ticket.number}-sha`)
          },
          review: async (findings) => {
            reviewAttempt += 1
            reviewed.push({ number: ticket.number, findings })
            return review?.(ticket, reviewAttempt) ?? reviewOutput({ decision: "approved" })
          },
          close: async () => {
            closedSessions.push(ticket.number)
          },
        }
      },
    },
  }

  return {
    adapters,
    closed,
    discarded,
    fastForwards,
    implemented,
    reviewed,
    comments,
    labels,
    board,
    assignments,
    closedSessions,
    statusEvents,
    integrationTip: () => refs.get(INTEGRATION),
    commentsOn: (number: number) => comments.filter((c) => c.number === number),
  }
}

describe("runSpec", () => {
  it("lands a linear chain in dependency order, one fast-forward and close per ticket", async () => {
    const world = createWorld({
      tickets: [{ number: 12, blockedBy: [11] }, { number: 11, blockedBy: [10] }, { number: 10 }],
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toEqual([
      {
        number: 10,
        branch: "sandcastle/issue-10",
        baseSha: MAIN_SHA,
        findings: [],
        previousFailure: null,
      },
      {
        number: 11,
        branch: "sandcastle/issue-11",
        baseSha: "10-sha",
        findings: [],
        previousFailure: null,
      },
      {
        number: 12,
        branch: "sandcastle/issue-12",
        baseSha: "11-sha",
        findings: [],
        previousFailure: null,
      },
    ])
    expect(world.fastForwards).toEqual([
      { from: MAIN_SHA, to: "10-sha" },
      { from: "10-sha", to: "11-sha" },
      { from: "11-sha", to: "12-sha" },
    ])
    expect(world.closed.map((c) => c.number)).toEqual([10, 11, 12])
    expect(world.closed[0].comment).toContain("spec/9")
    expect(world.integrationTip()).toBe("12-sha")
    expect(summary).toEqual({
      landed: [10, 11, 12],
      alreadyDone: [],
      failed: [],
      skipped: [],
      subscriptionLimit: null,
      rebaseNeeded: false,
    })
  })

  it("ignores blockers outside the spec", async () => {
    const world = createWorld({
      tickets: [
        { number: 10, blockedBy: [3] },
        { number: 11, blockedBy: [10, 4] },
      ],
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(summary.landed).toEqual([10, 11])
  })

  it("runs an issue without sub-issues as its own single ticket", async () => {
    const world = createWorld({ tickets: [] })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toEqual([
      {
        number: SPEC,
        branch: "sandcastle/issue-9",
        baseSha: MAIN_SHA,
        findings: [],
        previousFailure: null,
      },
    ])
    expect(world.closed.map((c) => c.number)).toEqual([SPEC])
    expect(world.integrationTip()).toBe("9-sha")
    expect(summary.landed).toEqual([SPEC])
  })

  it("leaves a closed issue without sub-issues alone", async () => {
    const world = createWorld({ tickets: [], specState: "closed" })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toEqual([])
    expect(summary.alreadyDone).toEqual([SPEC])
  })

  it("aborts on a cycle inside the spec before any agent starts", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }, { number: 11, blockedBy: [12] }, { number: 12, blockedBy: [11] }],
    })

    await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(/cycle.*#11.*#12/)
    expect(world.implemented).toEqual([])
    expect(world.integrationTip()).toBeUndefined()
  })

  it("reruns on the existing integration branch, skipping closed tickets and restarting open ones fresh", async () => {
    const world = createWorld({
      existingIntegrationTip: "10-sha",
      tickets: [
        { number: 10, state: "closed" },
        { number: 11, blockedBy: [10] },
      ],
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.discarded).toEqual(["sandcastle/issue-11"])
    expect(world.implemented).toEqual([
      {
        number: 11,
        branch: "sandcastle/issue-11",
        baseSha: "10-sha",
        findings: [],
        previousFailure: null,
      },
    ])
    expect(world.fastForwards).toEqual([{ from: "10-sha", to: "11-sha" }])
    expect(summary).toEqual({
      landed: [11],
      alreadyDone: [10],
      failed: [],
      skipped: [],
      subscriptionLimit: null,
      rebaseNeeded: false,
    })
  })

  it("stops loudly when the integration branch moved under the run", async () => {
    const world = createWorld({ tickets: [{ number: 10 }, { number: 11 }] })
    world.adapters.git.fastForward = async () => ({ kind: "moved", actualSha: "someone-else" })

    await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(
      /spec\/9 moved.*main-sha.*someone-else/
    )
    expect(world.closed).toEqual([])
    expect(world.implemented.map((i) => i.number)).toEqual([10])
  })

  it("refuses to start while the integration branch is checked out in a worktree", async () => {
    const world = createWorld({
      existingIntegrationTip: "10-sha",
      tickets: [{ number: 10 }],
      checkedOut: { "spec/9": ["/repo/wt"] },
    })

    await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(
      /spec\/9.*checked out.*\/repo\/wt/
    )
    expect(world.implemented).toEqual([])
    expect(world.discarded).toEqual([])
  })

  it("counts a failed implementer run as an attempt and hands the ticket over with the reason", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      implement: () => ({
        kind: "failed",
        reason: "unit suite ran 0 tests",
        agentMessage: "",
      }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toHaveLength(3)
    expect(world.reviewed).toEqual([])
    expect(world.labels).toEqual([{ number: 10, label: "ready-for-human" }])
    expect(world.comments[0].body).toContain("unit suite ran 0 tests")
    expect(world.closed).toEqual([])
    expect(world.integrationTip()).toBe(MAIN_SHA)
    expect(summary.failed).toEqual([10])
  })

  it("hands hard findings back to the implementer and re-reviews only those", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      implement: (_ticket, _baseSha, attempt) => green(`10-sha-${attempt}`),
      review: (_ticket, attempt) =>
        attempt === 1
          ? reviewOutput({ decision: "rework", findings: ["AC 2 is missing", "uses an enum"] })
          : reviewOutput({ decision: "approved" }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented.map((i) => i.findings)).toEqual([
      [],
      ["AC 2 is missing", "uses an enum"],
    ])
    expect(world.reviewed.map((r) => r.findings)).toEqual([[], ["AC 2 is missing", "uses an enum"]])
    expect(world.fastForwards).toEqual([{ from: MAIN_SHA, to: "10-sha-2" }])
    expect(world.closedSessions).toEqual([10])
    expect(summary.landed).toEqual([10])
  })

  it("posts judgement-call notes as a ticket comment and lands without rework", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      review: () =>
        reviewOutput({
          decision: "approved",
          notes: ["possible Feature Envy in loadSpec", "name `x` could be clearer"],
        }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toHaveLength(1)
    const notes = world.commentsOn(10)
    expect(notes).toHaveLength(1)
    expect(notes[0].body).toContain("- possible Feature Envy in loadSpec")
    expect(notes[0].body).toContain("- name `x` could be clearer")
    expect(summary.landed).toEqual([10])
  })

  it("posts no comment when the reviewer has no notes", async () => {
    const world = createWorld({ tickets: [{ number: 10 }] })

    await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.commentsOn(10)).toEqual([])
  })

  it("hands a ticket to a human after three rejected attempts, without landing it", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      review: (_ticket, attempt) =>
        reviewOutput({ decision: "rework", findings: [`AC 2 still missing (round ${attempt})`] }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toHaveLength(3)
    expect(world.labels).toEqual([{ number: 10, label: "ready-for-human" }])
    const failure = world.comments.find((c) => c.number === 10)
    expect(failure?.body).toContain("3 attempts")
    expect(failure?.body).toContain("sandcastle/issue-10")
    expect(failure?.body).toContain("- AC 2 still missing (round 3)")
    expect(world.fastForwards).toEqual([])
    expect(world.closed).toEqual([])
    expect(world.discarded).toEqual(["sandcastle/issue-10"])
    expect(world.closedSessions).toEqual([10])
    expect(summary).toEqual({
      landed: [],
      alreadyDone: [],
      failed: [10],
      skipped: [],
      subscriptionLimit: null,
      rebaseNeeded: false,
    })
  })

  it("skips every ticket that depends on a failed one, transitively, and lands the independent ones", async () => {
    const world = createWorld({
      tickets: [
        { number: 10 },
        { number: 11, blockedBy: [10] },
        { number: 12, blockedBy: [11] },
        { number: 13 },
      ],
      review: (ticket) =>
        ticket.number === 10
          ? reviewOutput({ decision: "rework", findings: ["impossible criterion"] })
          : reviewOutput({ decision: "approved" }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(new Set(world.implemented.map((i) => i.number))).toEqual(new Set([10, 13]))
    expect(world.fastForwards).toEqual([{ from: MAIN_SHA, to: "13-sha" }])
    expect(world.closed.map((c) => c.number)).toEqual([13])
    expect(world.labels.map((l) => l.number)).toEqual([10])
    expect(summary).toEqual({
      landed: [13],
      alreadyDone: [],
      failed: [10],
      skipped: [11, 12],
      subscriptionLimit: null,
      rebaseNeeded: false,
    })
  })

  it("counts an invalid verdict as an attempt and reviews again without reimplementing", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      review: (_ticket, attempt) =>
        attempt === 1
          ? { kind: "completed", output: '<verdict>{"decision": "maybe"}</verdict>' }
          : reviewOutput({ decision: "approved" }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toHaveLength(1)
    expect(world.reviewed).toHaveLength(2)
    expect(summary.landed).toEqual([10])
  })

  it("fails a ticket whose reviewer never produces a valid verdict", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      review: () => ({ kind: "completed", output: "Looks good to me." }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.reviewed).toHaveLength(3)
    expect(world.comments[0].body).toContain("no <verdict> block")
    expect(world.fastForwards).toEqual([])
    expect(summary.failed).toEqual([10])
  })

  it("accepts a verdict wrapped in a json fence and ignores earlier verdict blocks", async () => {
    const world = createWorld({
      tickets: [{ number: 10 }],
      review: () => ({
        kind: "completed",
        output:
          '<verdict>{"decision": "rework", "findings": ["draft"], "notes": []}</verdict>\n' +
          'Changed my mind.\n<verdict>\n```json\n{"decision": "approved", "notes": []}\n```\n</verdict>',
      }),
    })

    const summary = await runSpec(SPEC, world.adapters, OPTIONS)

    expect(world.implemented).toHaveLength(1)
    expect(summary.landed).toEqual([10])
  })

  describe("runtime guards", () => {
    it("counts an implementer timeout as an attempt and lands on the next one", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) =>
          attempt === 1 ? { kind: "timeout", reason: "idle for 900 seconds" } : green("10-sha"),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented).toHaveLength(2)
      expect(summary.landed).toEqual([10])
    })

    it("fails a ticket after three timeouts and names the timeout in the hand-over", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: () => ({ kind: "timeout", reason: "wall-clock limit of 60 minutes reached" }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented).toHaveLength(3)
      expect(world.labels).toEqual([{ number: 10, label: "ready-for-human" }])
      expect(world.commentsOn(10)[0].body).toContain("wall-clock limit of 60 minutes reached")
      expect(summary.failed).toEqual([10])
    })

    it("counts a reviewer timeout as an attempt and reviews again without reimplementing", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        review: (_ticket, attempt) =>
          attempt === 1
            ? { kind: "timeout", reason: "wall-clock limit of 20 minutes reached", output: "" }
            : reviewOutput({ decision: "approved" }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented).toHaveLength(1)
      expect(world.reviewed).toHaveLength(2)
      expect(summary.landed).toEqual([10])
    })

    describe("a reviewer that times out after printing", () => {
      const timedOutAfter = (verdict: VerdictSeed) =>
        ({
          kind: "timeout",
          reason: "idle for 900 seconds",
          output: reviewOutput(verdict).output,
        }) satisfies ReviewerResult

      it("lands the ticket on an approved verdict", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          review: () => timedOutAfter({ decision: "approved" }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.reviewed).toHaveLength(1)
        expect(world.fastForwards).toEqual([{ from: MAIN_SHA, to: "10-sha" }])
        expect(summary.landed).toEqual([10])
      })

      it("hands the findings of a rework verdict to the implementer and posts its notes", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          implement: (_ticket, _baseSha, attempt) => green(`10-sha-${attempt}`),
          review: (_ticket, attempt) =>
            attempt === 1
              ? timedOutAfter({
                  decision: "rework",
                  findings: ["AC 2 is missing"],
                  notes: ["name `x` could be clearer"],
                })
              : reviewOutput({ decision: "approved" }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.implemented.map((i) => i.findings)).toEqual([[], ["AC 2 is missing"]])
        const notes = world.commentsOn(10)
        expect(notes).toHaveLength(1)
        expect(notes[0].body).toContain("- name `x` could be clearer")
        expect(summary.landed).toEqual([10])
      })

      it("counts as a reviewer timeout without a verdict", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          review: () => ({
            kind: "timeout",
            reason: "idle for 900 seconds",
            output: "Standards: fine.\nStill checking the spec.",
          }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.reviewed).toHaveLength(3)
        expect(world.implemented).toHaveLength(1)
        expect(world.commentsOn(10)[0].body).toContain(
          "The last attempt broke off. Reviewer timed out: idle for 900 seconds"
        )
        expect(summary.failed).toEqual([10])
      })

      it("counts as a reviewer timeout with an invalid verdict", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          review: () => ({
            kind: "timeout",
            reason: "idle for 900 seconds",
            output: '<verdict>{"decision": "maybe"}</verdict>',
          }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.reviewed).toHaveLength(3)
        expect(world.commentsOn(10)[0].body).toContain(
          "The last attempt broke off. Reviewer timed out: idle for 900 seconds"
        )
        expect(summary.failed).toEqual([10])
      })
    })

    it("ends the run at the subscription limit and puts the current ticket back on Todo", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }, { number: 11 }, { number: 12 }],
        implement: (ticket) =>
          ticket.number === 11 ? { kind: "limit" } : green(`${ticket.number}-sha`),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented.map((i) => i.number)).toEqual([10, 11])
      expect(world.fastForwards).toEqual([{ from: MAIN_SHA, to: "10-sha" }])
      expect(world.board.filter((b) => b.number === 11)).toEqual([
        { number: 11, status: "inProgress" },
        { number: 11, status: "todo" },
      ])
      expect(world.assignments.filter((a) => a.number === 11)).toEqual([
        { number: 11, assigned: true },
        { number: 11, assigned: false },
      ])
      expect(world.labels).toEqual([])
      expect(world.closedSessions).toEqual([10, 11])
      expect(summary).toMatchObject({
        landed: [10],
        failed: [],
        subscriptionLimit: { ticket: 11, notStarted: [12] },
      })
    })

    it("consumes no attempt when the limit hits a review after two rejected rounds", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        review: (_ticket, attempt) =>
          attempt === 3
            ? { kind: "limit" }
            : reviewOutput({ decision: "rework", findings: ["AC 2 is missing"] }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.labels).toEqual([])
      expect(world.commentsOn(10)).toEqual([])
      expect(summary).toMatchObject({
        failed: [],
        subscriptionLimit: { ticket: 10, notStarted: [] },
      })
    })
  })

  describe("the check gate", () => {
    // The first attempt is rejected for `problem`, the second is green.
    const rejectedOnce = (first: ReturnType<typeof completed>) =>
      createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) => (attempt === 1 ? first : green("10-sha")),
      })

    it("lands a ticket whose report is green", async () => {
      const world = createWorld({ tickets: [{ number: 10 }] })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(summary.landed).toEqual([10])
      expect(world.implemented).toHaveLength(1)
    })

    it("sends a red check back with its output and reviews only the fixed attempt", async () => {
      const world = rejectedOnce(
        completed("10-bad", {
          checks: withChecks(failedLint("app/a.ts\n  3:1  error  no-explicit-any")),
        })
      )

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented[1].previousFailure).toContain("`lint` failed")
      expect(world.implemented[1].previousFailure).toContain("3:1  error  no-explicit-any")
      expect(world.reviewed).toHaveLength(1)
      expect(world.closed[0].comment).toContain("10-sha")
      expect(summary.landed).toEqual([10])
    })

    it("lists several red checks in one rework section", async () => {
      const world = rejectedOnce(
        completed("10-bad", {
          checks: withChecks(
            failedLint("lint output"),
            check("typecheck", { status: "failed", output: "TS2322 here" }),
            check("format", { status: "failed", output: "Code style issues found" })
          ),
        })
      )

      await runSpec(SPEC, world.adapters, OPTIONS)

      const rework = world.implemented[1].previousFailure
      expect(rework).toContain("lint output")
      expect(rework).toContain("TS2322 here")
      expect(rework).toContain("Code style issues found")
    })

    it("caps a long output at about 3000 characters", async () => {
      const world = rejectedOnce(
        completed("10-bad", { checks: withChecks(failedLint("x".repeat(10_000))) })
      )

      await runSpec(SPEC, world.adapters, OPTIONS)

      const rework = world.implemented[1].previousFailure ?? ""
      expect(rework).toContain("x".repeat(3000))
      expect(rework).not.toContain("x".repeat(3001))
      expect(rework.length).toBeLessThan(3500)
    })

    it("names failing Vitest tests by file, name and error", async () => {
      const world = rejectedOnce(
        completed("10-bad", {
          checks: withChecks(
            check("unit", {
              status: "failed",
              passedTests: 11,
              failedTests: [
                {
                  file: "lib/dates.test.ts",
                  test: "parses a leap day",
                  error: "AssertionError: expected 28 to be 29",
                },
              ],
            })
          ),
        })
      )

      await runSpec(SPEC, world.adapters, OPTIONS)

      const rework = world.implemented[1].previousFailure
      expect(rework).toContain("lib/dates.test.ts")
      expect(rework).toContain("parses a leap day")
      expect(rework).toContain("expected 28 to be 29")
    })

    it("fails an attempt whose unit project passed no test", async () => {
      const world = rejectedOnce(
        completed("10-bad", { checks: withChecks(check("unit", { passedTests: 0 })) })
      )

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented[1].previousFailure).toContain("passed 0 tests")
      expect(world.reviewed).toHaveLength(1)
    })

    describe("tamper check", () => {
      it.each([
        [
          "a changed ESLint config",
          { changedProtectedFiles: ["eslint.config.js"] },
          "eslint.config.js",
        ],
        [
          "a changed TypeScript config",
          { changedProtectedFiles: ["tsconfig.app.json"] },
          "tsconfig.app.json",
        ],
        [
          "a changed `scripts` field",
          {
            packageJsonAtBase: packageJson(),
            packageJsonAtHead: packageJson({ scripts: { check: "tsc -b" } }),
          },
          "`scripts` field of `package.json`",
        ],
        [
          "an added `prettier` field",
          {
            packageJsonAtBase: packageJson(),
            packageJsonAtHead: packageJson({ prettier: { printWidth: 400 } }),
          },
          "`prettier` field of `package.json`",
        ],
        [
          "a package.json that no longer parses",
          { packageJsonAtBase: packageJson(), packageJsonAtHead: "{" },
          "`package.json` is not valid JSON",
        ],
        [
          "a new suppression",
          {
            suppressionsAtBase: suppressions(2),
            suppressionsAtHead: suppressions(2, "no-explicit-any"),
          },
          "New suppression of `no-explicit-any`",
        ],
        [
          "a raised suppression count",
          { suppressionsAtBase: suppressions(2), suppressionsAtHead: suppressions(3) },
          "went from 2 to 3",
        ],
        [
          "a suppressions file created from nothing",
          { suppressionsAtBase: null, suppressionsAtHead: suppressions(1) },
          "New suppression",
        ],
        [
          "an added eslint-disable directive",
          { addedDirectives: ["app/a.ts: // eslint-disable-next-line no-console"] },
          "app/a.ts: // eslint-disable-next-line no-console",
        ],
      ])("rejects %s and explains why", async (_name, tamper, expected) => {
        const world = rejectedOnce(completed("10-bad", { tamper }))

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        const rework = world.implemented[1].previousFailure
        expect(rework).toContain(expected)
        expect(rework).toMatch(/not yours to change|may only shrink|silences a rule/)
        expect(summary.landed).toEqual([10])
      })

      it("lets a changed dependency pass", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          implement: () =>
            completed("10-sha", {
              tamper: {
                packageJsonAtBase: packageJson(),
                packageJsonAtHead: packageJson({
                  dependencies: { zod: "^4.4.0", "fast-equals": "^5.0.0" },
                }),
              },
            }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.implemented).toHaveLength(1)
        expect(summary.landed).toEqual([10])
      })

      it("lets a shrinking suppression pass", async () => {
        const world = createWorld({
          tickets: [{ number: 10 }],
          implement: () =>
            completed("10-sha", {
              tamper: { suppressionsAtBase: suppressions(3), suppressionsAtHead: suppressions(2) },
            }),
        })

        const summary = await runSpec(SPEC, world.adapters, OPTIONS)

        expect(world.implemented).toHaveLength(1)
        expect(summary.landed).toEqual([10])
      })
    })

    it("names the checks still failing in the failure comment", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: () =>
          completed("10-bad", {
            checks: withChecks(failedLint("boom"), check("format", { status: "failed" })),
            tamper: { addedDirectives: ["app/a.ts: // eslint-disable-next-line"] },
          }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      const comment = world.commentsOn(10)[0].body
      expect(comment).toContain("Still failing")
      expect(comment).toContain("`lint` failed")
      expect(comment).toContain("`format` failed")
      expect(comment).toContain("`eslint-disable` added")
      expect(world.reviewed).toEqual([])
      expect(summary.failed).toEqual([10])
    })

    it("doesn't name old gate failures when the last attempt never reached the gate", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) =>
          attempt < 3
            ? completed(`10-bad-${attempt}`, { checks: withChecks(failedLint("boom")) })
            : { kind: "timeout", reason: "wall-clock limit of 60 minutes reached" },
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      const comment = world.commentsOn(10)[0].body
      expect(comment).not.toContain("Still failing")
      expect(comment).toContain("wall-clock limit of 60 minutes reached")
      expect(summary.failed).toEqual([10])
    })
  })

  describe("feedback after a failed attempt", () => {
    it("tells the next implementer attempt why the host rejected the previous one", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) =>
          attempt === 1
            ? {
                kind: "failed",
                reason: "unit suite ran 0 tests",
                agentMessage: "Skipped them.",
              }
            : green("10-sha"),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented.map((i) => i.previousFailure)).toEqual([
        null,
        "unit suite ran 0 tests",
      ])
      // Nothing was reviewed yet, so the first review still covers the whole diff.
      expect(world.reviewed.map((r) => r.findings)).toEqual([[]])
      expect(summary.landed).toEqual([10])
    })

    it("tells the next implementer attempt that the previous one timed out", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) =>
          attempt === 1
            ? { kind: "timeout", reason: "wall-clock limit of 60 minutes reached" }
            : green("10-sha"),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented[1].previousFailure).toContain(
        "wall-clock limit of 60 minutes reached"
      )
    })

    it("hands review findings, not an old host failure, to the attempt after a rework verdict", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_ticket, _baseSha, attempt) =>
          attempt === 1
            ? { kind: "failed", reason: "agent made no commits", agentMessage: "Nothing to do." }
            : green(`10-sha-${attempt}`),
        review: (_ticket, attempt) =>
          attempt === 1
            ? reviewOutput({ decision: "rework", findings: ["AC 2 is missing"] })
            : reviewOutput({ decision: "approved" }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.implemented.map((i) => [i.findings, i.previousFailure])).toEqual([
        [[], null],
        [[], "agent made no commits"],
        [["AC 2 is missing"], null],
      ])
    })

    it("quotes the implementer's last message in the hand-over", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: () => ({
          kind: "failed",
          reason: "agent made no commits",
          agentMessage: "The criterion contradicts itself.\nPlease clarify it.",
        }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      const failure = world.commentsOn(10)[0].body
      expect(failure).toContain("agent made no commits")
      expect(failure).toContain("> The criterion contradicts itself.\n> Please clarify it.")
    })
  })

  describe("summary", () => {
    it("posts landed, failed and skipped tickets as a comment on the spec issue", async () => {
      const world = createWorld({
        tickets: [
          { number: 9, state: "closed" },
          { number: 10 },
          { number: 11 },
          { number: 12, blockedBy: [11] },
        ],
        review: (ticket) =>
          ticket.number === 11
            ? reviewOutput({ decision: "rework", findings: ["impossible criterion"] })
            : reviewOutput({ decision: "approved" }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      const posted = world.commentsOn(SPEC)
      expect(posted).toHaveLength(1)
      expect(posted[0].body).toBe(formatSummary(SPEC, summary))
      expect(posted[0].body).toMatch(/^Landed on `spec\/9`: #10$/m)
      expect(posted[0].body).toMatch(/^Already closed: #9$/m)
      expect(posted[0].body).toMatch(/^Failed, labelled ready-for-human: #11$/m)
      expect(posted[0].body).toMatch(/^Skipped, depend on a failed ticket: #12$/m)
      expect(posted[0].body).not.toMatch(/rebase/i)
      expect(posted[0].body).not.toMatch(/limit/i)
    })

    it("reminds me to rebase the integration branch when main has moved", async () => {
      const world = createWorld({ tickets: [{ number: 10 }], mainAhead: true })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(summary.rebaseNeeded).toBe(true)
      expect(world.commentsOn(SPEC)[0].body).toContain("Rebase `spec/9` onto `main`")
    })

    it("says where the subscription limit stopped the run", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }, { number: 11 }],
        implement: () => ({ kind: "limit" }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      const body = world.commentsOn(SPEC)[0].body
      expect(body).toMatch(/subscription limit.*#10/)
      expect(body).toMatch(/^Not started: #11$/m)
    })

    it("posts no summary when the run aborts", async () => {
      const world = createWorld({
        tickets: [
          { number: 11, blockedBy: [12] },
          { number: 12, blockedBy: [11] },
        ],
      })

      await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(/cycle/)
      expect(world.commentsOn(SPEC)).toEqual([])
    })
  })

  describe("board", () => {
    it("moves a ticket to In Progress and assigns it when it starts", async () => {
      const world = createWorld({ tickets: [{ number: 10 }] })
      world.adapters.agent.openTicket = async () => {
        expect(world.board).toEqual([{ number: 10, status: "inProgress" }])
        expect(world.assignments).toEqual([{ number: 10, assigned: true }])
        throw new Error("stop after start")
      }

      await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow("stop after start")
    })

    it("moves a landed ticket to Done", async () => {
      const world = createWorld({ tickets: [{ number: 10 }] })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.closed.map((c) => c.number)).toEqual([10])
      expect(world.board).toEqual([
        { number: 10, status: "inProgress" },
        { number: 10, status: "done" },
      ])
    })

    it("moves a failed ticket back to Todo and unassigns it", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        review: () => reviewOutput({ decision: "rework", findings: ["AC 2 is missing"] }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(world.board).toEqual([
        { number: 10, status: "inProgress" },
        { number: 10, status: "todo" },
      ])
      expect(world.assignments).toEqual([
        { number: 10, assigned: true },
        { number: 10, assigned: false },
      ])
    })

    it("moves a ticket to Todo once its last open blocker lands, and only then", async () => {
      const world = createWorld({
        tickets: [
          { number: 10 },
          { number: 11 },
          { number: 12, blockedBy: [10, 11] },
          { number: 13, blockedBy: [10, 3] },
        ],
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      // 12 waits for 11 as well; 13 keeps an open blocker outside the spec.
      const todo = world.board.filter((b) => b.status === "todo").map((b) => b.number)
      expect(todo).toEqual([12])
      const landedAt = world.board.findIndex((b) => b.number === 11 && b.status === "done")
      expect(world.board[landedAt + 1]).toEqual({ number: 12, status: "todo" })
    })

    it("leaves tickets that depend on a failed ticket untouched on the board", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }, { number: 11, blockedBy: [10] }],
        review: () => reviewOutput({ decision: "rework", findings: ["impossible criterion"] }),
      })

      const summary = await runSpec(SPEC, world.adapters, OPTIONS)

      expect(summary.skipped).toEqual([11])
      expect(world.board.filter((b) => b.number === 11)).toEqual([])
      expect(world.assignments.filter((a) => a.number === 11)).toEqual([])
    })

    it("puts the current ticket back on Todo when an unexpected error ends the run", async () => {
      const world = createWorld({ tickets: [{ number: 10 }, { number: 11 }] })
      const openTicket = world.adapters.agent.openTicket
      world.adapters.agent.openTicket = async (input) => {
        const session = await openTicket(input)
        return {
          ...session,
          implement: async () => {
            throw new Error("claude-code exited with code 1: Not logged in")
          },
        }
      }

      await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow("Not logged in")
      expect(world.board).toEqual([
        { number: 10, status: "inProgress" },
        { number: 10, status: "todo" },
      ])
      expect(world.assignments).toEqual([
        { number: 10, assigned: true },
        { number: 10, assigned: false },
      ])
      expect(world.closedSessions).toEqual([10])
    })

    it("puts an approved ticket back on Todo when the integration branch moved", async () => {
      const world = createWorld({ tickets: [{ number: 10 }] })
      world.adapters.git.fastForward = async () => ({ kind: "moved", actualSha: "someone-else" })

      await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(/moved/)
      expect(world.board).toEqual([
        { number: 10, status: "inProgress" },
        { number: 10, status: "todo" },
      ])
      expect(world.assignments.at(-1)).toEqual({ number: 10, assigned: false })
    })
  })

  describe("status events", () => {
    // The events without their payloads beyond what identifies them, in order.
    const trace = (events: StatusEvent[]) =>
      events.map((e) => {
        switch (e.kind) {
          case "runStarted":
            return `start ${e.tickets.map((t) => t.number).join(",")}${e.standalone ? " standalone" : ""}`
          case "ticket":
            return `#${e.ticket} ${e.state}`
          case "phase":
            return `#${e.ticket} ${e.phase}${e.attempt === undefined ? "" : ` ${e.attempt}`}`
          case "agentLog":
            return `log ${e.path}`
          case "checks":
            return "checks"
          case "runEnded":
            return `end ${e.result}`
        }
      })

    it("reports every phase of a landed ticket, the agent's progress included", async () => {
      const world = createWorld({
        tickets: [{ number: 10, state: "closed" }, { number: 11 }],
        progress: [{ kind: "agentLog", path: "/logs/impl.log" }, { kind: "checks" }],
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(trace(world.statusEvents)).toEqual([
        "start 10,11",
        "#10 alreadyDone",
        "#11 setup",
        "#11 implementing 1",
        "log /logs/impl.log",
        "checks",
        "#11 reviewing 1",
        "#11 landing",
        "#11 landed",
        "end finished",
      ])
      expect(world.statusEvents[0]).toMatchObject({
        spec: { number: SPEC, title: "Spec 9" },
        tickets: [
          { number: 10, title: "Ticket 10" },
          { number: 11, title: "Ticket 11" },
        ],
        maxAttempts: 3,
      })
      expect(world.statusEvents.at(-1)).toMatchObject({
        summary: { landed: [11], alreadyDone: [10] },
      })
    })

    it("counts attempts across a failed gate and a rejected review", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }],
        implement: (_, __, attempt) =>
          attempt === 1
            ? completed("a", { checks: withChecks(failedLint("boom")) })
            : green(`sha-${attempt}`),
        review: (_, attempt) =>
          attempt === 1
            ? reviewOutput({ decision: "rework", findings: ["fix it"] })
            : reviewOutput({ decision: "approved" }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(trace(world.statusEvents)).toEqual([
        "start 10",
        "#10 setup",
        "#10 implementing 1",
        "#10 implementing 2",
        "#10 reviewing 2",
        "#10 implementing 3",
        "#10 reviewing 3",
        "#10 landing",
        "#10 landed",
        "end finished",
      ])
    })

    it("reports a failed ticket and the dependents it takes down", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }, { number: 11, blockedBy: [10] }, { number: 12 }],
        review: (ticket) =>
          ticket.number === 10
            ? reviewOutput({ decision: "rework", findings: ["no"] })
            : reviewOutput({ decision: "approved" }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      const trail = trace(world.statusEvents)
      expect(trail.filter((e) => /^#\d+ (failed|skipped|landed)$/.test(e))).toEqual([
        "#10 failed",
        "#11 skipped",
        "#12 landed",
      ])
      expect(trail.at(-1)).toBe("end finished")
    })

    it("marks the rest as not started when the subscription limit ends the run", async () => {
      const world = createWorld({
        tickets: [{ number: 10 }, { number: 11 }, { number: 12, state: "closed" }],
        implement: () => ({ kind: "limit" }),
      })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(trace(world.statusEvents)).toEqual([
        "start 10,11,12",
        "#10 setup",
        "#10 implementing 1",
        "#11 notStarted",
        "#12 alreadyDone",
        "end limit",
      ])
    })

    it("reports an issue without sub-issues as a standalone run", async () => {
      const world = createWorld({ tickets: [] })

      await runSpec(SPEC, world.adapters, OPTIONS)

      expect(trace(world.statusEvents)[0]).toBe("start 9 standalone")
    })

    it("leaves the end of a run that throws to the caller", async () => {
      const world = createWorld({ tickets: [{ number: 10 }] })
      world.adapters.git.fastForward = async () => ({ kind: "moved", actualSha: "someone-else" })

      await expect(runSpec(SPEC, world.adapters, OPTIONS)).rejects.toThrow(/moved/)

      expect(trace(world.statusEvents).some((e) => e.startsWith("end"))).toBe(false)
    })
  })
})
