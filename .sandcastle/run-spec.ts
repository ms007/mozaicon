import { type Gate, judgeGate } from "./gate"
import type { AgentProgress, StatusSink } from "./run-status"
import { parseVerdict } from "./verdict"

export type Ticket = {
  number: number
  title: string
  body: string
  state: "open" | "closed"
  blockedBy: number[]
}

// An issue without sub-issues has no tickets and runs as its own single ticket.
type Spec = {
  number: number
  title: string
  body: string
  state: Ticket["state"]
  tickets: Ticket[]
}

// The board columns the loop moves tickets into. Blocked is only ever left,
// never entered: a ticket starts there when it is cut and the loop only lifts it.
export type BoardStatus = "todo" | "inProgress" | "done"

// An issue the closed ticket was blocking, as GitHub sees it right after the close.
type Dependent = {
  number: number
  open: boolean
  openBlockers: number
}

export type Tracker = {
  loadSpec: (number: number) => Promise<Spec>
  closeTicket: (number: number, comment: string) => Promise<void>
  comment: (number: number, body: string) => Promise<void>
  addLabel: (number: number, label: string) => Promise<void>
  setStatus: (number: number, status: BoardStatus) => Promise<void>
  // Assigns or unassigns the developer whose `gh` login runs the script.
  assign: (number: number) => Promise<void>
  unassign: (number: number) => Promise<void>
  dependents: (number: number) => Promise<Dependent[]>
}

export type TicketInput = {
  ticket: Ticket
  spec: Spec
  branch: string
  baseSha: string
  // Where the adapter tells the run what its agents are doing.
  report: (progress: AgentProgress) => void
}

// A failure is a host check the adapter itself rejected; `agentMessage` is what
// the agent said last. A completed run carries the raw gate facts, which the
// loop judges. A timeout is an idle, completion-grace or wall-clock limit hit by
// the agent. A limit is the developer's subscription limit, which ends the whole
// run.
export type ImplementerResult =
  | { kind: "completed"; headSha: string; gate: Gate }
  | { kind: "failed"; reason: string; agentMessage: string }
  | { kind: "timeout"; reason: string }
  | { kind: "limit" }

// The reviewer's raw output; the loop parses the verdict block itself. A timeout
// carries what the reviewer printed before it, which may already hold a verdict.
export type ReviewerResult =
  | { kind: "completed"; output: string }
  | { kind: "timeout"; reason: string; output: string }
  | { kind: "limit" }

// What the implementer is told about the attempt before it. `findings` are the
// previous review's hard findings; `previousFailure` is why the previous
// implementer run didn't reach a review. Both are empty on a first attempt.
export type Rework = {
  findings: string[]
  previousFailure: string | null
}

// One sandbox per ticket, shared by every implementer and reviewer run on it.
// `findings` for the review are the previous review's hard findings.
export type TicketSession = {
  implement: (rework: Rework) => Promise<ImplementerResult>
  review: (findings: string[]) => Promise<ReviewerResult>
  close: () => Promise<void>
}

export type Agent = {
  openTicket: (input: TicketInput) => Promise<TicketSession>
}

type FastForwardResult = { kind: "ok" } | { kind: "moved"; actualSha: string }

export type Git = {
  worktreesWithBranch: (branch: string) => Promise<string[]>
  isAncestor: (ancestor: string, descendant: string) => Promise<boolean>
  ensureIntegrationBranch: (branch: string, from: string) => Promise<string>
  discardBranch: (branch: string) => Promise<void>
  fastForward: (branch: string, expectedSha: string, newSha: string) => Promise<FastForwardResult>
}

export type Adapters = {
  tracker: Tracker
  git: Git
  agent: Agent
  status: StatusSink
}

export type RunOptions = {
  maxAttempts: number
}

export type RunSummary = {
  landed: number[]
  alreadyDone: number[]
  failed: number[]
  skipped: number[]
  // Set when the subscription limit ended the run early.
  subscriptionLimit: { ticket: number; notStarted: number[] } | null
  // True when main has commits the integration branch lacks.
  rebaseNeeded: boolean
}

type FailedOutcome = {
  findings: string[]
  lastProblem: string | null
  // What the host's last gate run found wrong, if the last attempt got that far.
  gateProblems: string[]
  agentMessage: string | null
}

const HUMAN_LABEL = "ready-for-human"

export const integrationBranchName = (specNumber: number) => `spec/${specNumber}`
const ticketBranchName = (ticketNumber: number) => `sandcastle/issue-${ticketNumber}`

// Kahn's algorithm over edges between the spec's own tickets. Ties keep the
// order the tracker returned the sub-issues in.
function orderTickets(tickets: Ticket[]) {
  const inSpec = new Set(tickets.map((t) => t.number))
  const pending = new Map(
    tickets.map((t) => [t.number, new Set(t.blockedBy.filter((n) => inSpec.has(n)))])
  )
  const ordered: Ticket[] = []

  while (ordered.length < tickets.length) {
    const next = tickets.find((t) => pending.get(t.number)?.size === 0)
    if (!next) {
      const stuck = [...pending.keys()].map((n) => `#${n}`).join(", ")
      throw new Error(`Blocking edges inside the spec form a cycle among ${stuck}`)
    }
    ordered.push(next)
    pending.delete(next.number)
    for (const blockers of pending.values()) blockers.delete(next.number)
  }

  return ordered
}

const bulletList = (items: string[]) => items.map((item) => `- ${item}`).join("\n")

const blockquote = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n")

function failureComment(
  { findings, lastProblem, gateProblems, agentMessage }: FailedOutcome,
  branch: string,
  maxAttempts: number
) {
  const sections = [`Not landed after ${maxAttempts} attempts. The work stays on \`${branch}\`.`]
  if (lastProblem) sections.push(`The last attempt broke off. ${lastProblem}`)
  if (gateProblems.length > 0) {
    sections.push(`Still failing after the last attempt:\n\n${bulletList(gateProblems)}`)
  }
  if (agentMessage?.trim()) {
    sections.push(`The implementer's last message:\n\n${blockquote(agentMessage)}`)
  }
  if (findings.length > 0) sections.push(`Open findings:\n\n${bulletList(findings)}`)
  return sections.join("\n\n")
}

const ticketList = (numbers: number[]) => numbers.map((n) => `#${n}`).join(", ") || "none"

// Printed at the end of a run and posted on the spec issue.
export function formatSummary(specNumber: number, summary: RunSummary) {
  const integrationBranch = integrationBranchName(specNumber)
  const lines = [
    `Landed on \`${integrationBranch}\`: ${ticketList(summary.landed)}`,
    `Already closed: ${ticketList(summary.alreadyDone)}`,
    `Failed, labelled ready-for-human: ${ticketList(summary.failed)}`,
    `Skipped, depend on a failed ticket: ${ticketList(summary.skipped)}`,
  ]
  if (summary.subscriptionLimit) {
    lines.push(
      `Not started: ${ticketList(summary.subscriptionLimit.notStarted)}`,
      "",
      `The run stopped at the subscription limit while working on #${summary.subscriptionLimit.ticket}. ` +
        "It is back on Todo, and a rerun picks up from there."
    )
  }
  if (summary.rebaseNeeded) {
    lines.push(
      "",
      `\`main\` has moved since \`${integrationBranch}\` branched off. ` +
        `Rebase \`${integrationBranch}\` onto \`main\` before fast-forwarding \`main\` to it.`
    )
  }
  return lines.join("\n")
}

// Runs implementer and reviewer until the reviewer approves, at most maxAttempts
// rounds. A failed or timed-out implementer run, a timed-out review and an
// invalid verdict each use up an attempt. A review that timed out after printing
// a valid verdict counts like a completed one. Hitting the subscription limit ends
// the loop at once without counting as an attempt. After a bad review only the
// review is repeated, since the implementer has nothing new to fix.
async function implementAndReview(
  ticketNumber: number,
  session: TicketSession,
  { tracker, status }: Pick<Adapters, "tracker" | "status">,
  { maxAttempts }: RunOptions
) {
  let findings: string[] = []
  let previousFailure: string | null = null
  let headSha: string | null = null
  let lastProblem: string | null = null
  let agentMessage: string | null = null
  let gateProblems: string[] = []

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (headSha === null) {
      status.emit({ kind: "phase", ticket: ticketNumber, phase: "implementing", attempt })
      const implemented = await session.implement({ findings, previousFailure })
      if (implemented.kind === "limit") return { kind: "limit" } as const
      // An attempt that never reached the gate says nothing about which checks fail now.
      gateProblems = []
      if (implemented.kind === "failed") {
        previousFailure = implemented.reason
        lastProblem = `Implementer: ${implemented.reason}`
        agentMessage = implemented.agentMessage
        continue
      }
      if (implemented.kind === "timeout") {
        previousFailure = `timed out, ${implemented.reason}`
        lastProblem = `Implementer timed out: ${implemented.reason}`
        agentMessage = null
        continue
      }
      const gate = judgeGate(implemented.gate)
      if (gate.sections.length > 0) {
        previousFailure = gate.sections.join("\n\n")
        gateProblems = gate.problems
        lastProblem = null
        agentMessage = null
        continue
      }
      headSha = implemented.headSha
      previousFailure = null
      gateProblems = []
    }
    agentMessage = null

    status.emit({ kind: "phase", ticket: ticketNumber, phase: "reviewing", attempt })
    const review = await session.review(findings)
    if (review.kind === "limit") return { kind: "limit" } as const
    const parsed = parseVerdict(review.output)
    if (parsed.kind === "invalid") {
      lastProblem =
        review.kind === "timeout"
          ? `Reviewer timed out: ${review.reason}`
          : `Reviewer: ${parsed.reason}`
      continue
    }
    lastProblem = null

    const { notes } = parsed.verdict
    if (notes.length > 0) {
      await tracker.comment(
        ticketNumber,
        `Review notes, attempt ${attempt}. Judgement calls only, none of them blocks the ticket:\n\n${bulletList(notes)}`
      )
    }
    if (parsed.verdict.decision === "approved") return { kind: "approved", headSha } as const
    findings = parsed.verdict.findings
    headSha = null
  }
  return { kind: "failed", findings, lastProblem, gateProblems, agentMessage } as const
}

type TicketOutcome = Awaited<ReturnType<typeof implementAndReview>>

// Back to Todo and unassigned, the state a rerun picks a ticket up from.
async function releaseTicket(tracker: Tracker, ticketNumber: number) {
  await tracker.setStatus(ticketNumber, "todo")
  await tracker.unassign(ticketNumber)
}

export async function runSpec(
  specNumber: number,
  { tracker, git, agent, status }: Adapters,
  options: RunOptions
) {
  const spec = await tracker.loadSpec(specNumber)
  // Like blockers outside a spec, blockers of a lone issue don't hold the run back.
  const tickets =
    spec.tickets.length > 0
      ? orderTickets(spec.tickets)
      : [
          {
            number: spec.number,
            title: spec.title,
            body: spec.body,
            state: spec.state,
            blockedBy: [],
          },
        ]
  const integrationBranch = integrationBranchName(specNumber)
  status.emit({
    kind: "runStarted",
    spec: { number: spec.number, title: spec.title },
    tickets: tickets.map(({ number, title }) => ({ number, title })),
    standalone: spec.tickets.length === 0,
    maxAttempts: options.maxAttempts,
  })

  // update-ref behind a checked-out branch would leave that worktree's index stale.
  const checkedOutAt = await git.worktreesWithBranch(integrationBranch)
  if (checkedOutAt.length > 0) {
    throw new Error(
      `${integrationBranch} is checked out in ${checkedOutAt.join(", ")}. Switch that worktree to another branch and rerun.`
    )
  }

  let tip = await git.ensureIntegrationBranch(integrationBranch, "main")
  const summary: RunSummary = {
    landed: [],
    alreadyDone: [],
    failed: [],
    skipped: [],
    subscriptionLimit: null,
    rebaseNeeded: false,
  }

  for (const [index, ticket] of tickets.entries()) {
    if (ticket.state === "closed") {
      summary.alreadyDone.push(ticket.number)
      status.emit({ kind: "ticket", ticket: ticket.number, state: "alreadyDone" })
      continue
    }
    // Tickets run in topological order, so checking direct blockers against
    // failed and skipped ones already covers transitive dependents.
    const missing = new Set([...summary.failed, ...summary.skipped])
    if (ticket.blockedBy.some((n) => missing.has(n))) {
      summary.skipped.push(ticket.number)
      status.emit({ kind: "ticket", ticket: ticket.number, state: "skipped" })
      continue
    }

    const branch = ticketBranchName(ticket.number)
    await git.discardBranch(branch)
    await tracker.setStatus(ticket.number, "inProgress")
    await tracker.assign(ticket.number)
    let outcome: TicketOutcome
    try {
      status.emit({ kind: "phase", ticket: ticket.number, phase: "setup" })
      const session = await agent.openTicket({
        ticket,
        spec,
        branch,
        baseSha: tip,
        report: (progress) => status.emit(progress),
      })
      outcome = await implementAndReview(
        ticket.number,
        session,
        { tracker, status },
        options
      ).finally(() => session.close())
      if (outcome.kind === "approved") {
        status.emit({ kind: "phase", ticket: ticket.number, phase: "landing" })
        const fastForward = await git.fastForward(integrationBranch, tip, outcome.headSha)
        if (fastForward.kind === "moved") {
          throw new Error(
            `${integrationBranch} moved during the run: expected ${tip}, found ${fastForward.actualSha}. ` +
              `Ticket #${ticket.number} stays open on ${branch}.`
          )
        }
      }
    } catch (error) {
      // Whatever ends the run here, the board must not show the ticket as running.
      await releaseTicket(tracker, ticket.number)
      throw error
    }

    if (outcome.kind === "limit") {
      // Nothing counts against the ticket, so a rerun starts it fresh.
      await releaseTicket(tracker, ticket.number)
      const rest = tickets.slice(index + 1)
      summary.alreadyDone.push(...rest.filter((t) => t.state === "closed").map((t) => t.number))
      summary.subscriptionLimit = {
        ticket: ticket.number,
        notStarted: rest.filter((t) => t.state === "open").map((t) => t.number),
      }
      for (const t of rest) {
        status.emit({
          kind: "ticket",
          ticket: t.number,
          state: t.state === "closed" ? "alreadyDone" : "notStarted",
        })
      }
      break
    }

    if (outcome.kind === "failed") {
      // The branch stays for inspection; only the next run discards it.
      await releaseTicket(tracker, ticket.number)
      await tracker.addLabel(ticket.number, HUMAN_LABEL)
      await tracker.comment(ticket.number, failureComment(outcome, branch, options.maxAttempts))
      summary.failed.push(ticket.number)
      status.emit({ kind: "ticket", ticket: ticket.number, state: "failed" })
      continue
    }
    const { headSha } = outcome
    tip = headSha
    await tracker.closeTicket(
      ticket.number,
      `Landed on \`${integrationBranch}\` at ${headSha}. ` +
        `It reaches \`main\` once the integration branch is fast-forwarded there.`
    )
    await tracker.setStatus(ticket.number, "done")
    // GitHub's blocker counts, not the spec's edges, so issues outside the spec move too.
    for (const dependent of await tracker.dependents(ticket.number)) {
      if (dependent.open && dependent.openBlockers === 0) {
        await tracker.setStatus(dependent.number, "todo")
      }
    }
    summary.landed.push(ticket.number)
    status.emit({ kind: "ticket", ticket: ticket.number, state: "landed" })
  }

  summary.rebaseNeeded = !(await git.isAncestor("main", integrationBranch))
  await tracker.comment(specNumber, formatSummary(specNumber, summary))
  status.emit({
    kind: "runEnded",
    result: summary.subscriptionLimit ? "limit" : "finished",
    summary,
  })
  return summary
}
