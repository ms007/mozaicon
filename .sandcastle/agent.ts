import {
  type Sandbox,
  type SandboxHooks,
  type SandboxRunOptions,
  claudeCode,
  createSandbox,
} from "@ai-hero/sandcastle"
import { docker } from "@ai-hero/sandcastle/sandboxes/docker"
import { readFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { checkReportSchema } from "../scripts/check-runner"
import type { TamperFacts } from "./gate"
import { type Agent, type Rework, type TicketInput, integrationBranchName } from "./run-spec"
import { addedDirectives, changedProtectedFiles } from "./tamper-facts"

// Named as Sandcastle's run options name them, so they spread straight in.
type AgentTimeouts = Pick<SandboxRunOptions, "idleTimeoutSeconds" | "completionTimeoutSeconds">

type SandcastleAgentOptions = {
  imageName: string
  implementerModel: string
  implementPrompt: string
  reviewerModel: string
  reviewPrompt: string
  logDir: string
  // The run's Docker network, which main.ts clears of containers on exit.
  network: string
  timeouts: AgentTimeouts
  implementerWallClockMinutes: number
  reviewerWallClockMinutes: number
}

// The fresh worktree has no node_modules. The lockfile is frozen so an install
// never changes what the ticket's diff contains.
const hooks = {
  sandbox: { onSandboxReady: [{ command: "pnpm install --frozen-lockfile" }] },
} satisfies SandboxHooks

// Outside the worktree so it never shows up in the agent's commits.
const CHECK_REPORT = "/tmp/check-report.json"

const SUPPRESSIONS_FILE = "eslint-suppressions.json"
const PACKAGE_JSON = "package.json"

// The report goes to a file because the checks print to stdout. A report that
// is missing or malformed fails the attempt, like a red check would.
async function runCheck(sandbox: Sandbox) {
  await sandbox.exec(`rm -f ${CHECK_REPORT} && pnpm check --report ${CHECK_REPORT}`)
  const file = await sandbox.exec(`cat ${CHECK_REPORT}`)
  if (file.exitCode !== 0)
    return { problem: "pnpm check wrote no report", report: undefined } as const

  let parsed
  try {
    parsed = checkReportSchema.safeParse(JSON.parse(file.stdout))
  } catch {
    return { problem: "the check report is not JSON", report: undefined } as const
  }
  if (!parsed.success)
    return { problem: "the check report has an unexpected shape", report: undefined } as const
  return { problem: undefined, report: parsed.data } as const
}

// The file's text at a revision, or null when it doesn't exist there.
async function fileAt(sandbox: Sandbox, revision: string, path: string) {
  const shown = await sandbox.exec(`git show ${revision}:${path}`)
  return shown.exitCode === 0 ? shown.stdout : null
}

async function gatherTamperFacts(sandbox: Sandbox, baseSha: string) {
  // Without --no-renames a file moved out of a protected folder shows only its new path.
  const names = await sandbox.exec(`git diff --name-only --no-renames ${baseSha}..HEAD`)
  if (names.exitCode !== 0) throw new Error(`git diff failed: ${names.stderr}`)
  const diff = await sandbox.exec(`git diff -U0 ${baseSha}..HEAD`)
  if (diff.exitCode !== 0) throw new Error(`git diff failed: ${diff.stderr}`)
  return {
    changedProtectedFiles: changedProtectedFiles(names.stdout.split("\n")),
    suppressionsAtBase: await fileAt(sandbox, baseSha, SUPPRESSIONS_FILE),
    suppressionsAtHead: await fileAt(sandbox, "HEAD", SUPPRESSIONS_FILE),
    packageJsonAtBase: await fileAt(sandbox, baseSha, PACKAGE_JSON),
    packageJsonAtHead: await fileAt(sandbox, "HEAD", PACKAGE_JSON),
    addedDirectives: addedDirectives(diff.stdout),
  } satisfies TamperFacts
}

// Claude Code's wording when the subscription window is used up. It has changed
// across versions: "Claude AI usage limit reached", "5-hour limit reached ∙ resets 3pm",
// "You've hit your limit · resets 3pm".
const SUBSCRIPTION_LIMIT =
  /usage limit reached|hit your (?:usage )?limit|(?:5-hour|weekly|session|opus) limit reached/i

// For a run that exits cleanly. Only the end of the output counts, so an agent
// that quotes the limit message mid-run (this runner's own source has it) is not
// mistaken for one that hit the limit.
const endsAtSubscriptionLimit = (output: string) => SUBSCRIPTION_LIMIT.test(output.slice(-500))

// Runs the agent under the idle, completion-grace and wall-clock limits and sorts
// out the two ways a run can end that the loop treats specially. Any other error
// still ends the whole run.
// After an abort or idle timeout Sandcastle stops waiting, but the agent process
// keeps running in the sandbox and would work alongside the next attempt. The
// bracket keeps the pattern from matching this shell's own command line.
async function stopAgents(sandbox: Sandbox) {
  await sandbox.exec(
    "pkill -f '[c]laude --print'; sleep 2; pkill -KILL -f '[c]laude --print'; true"
  )
}

async function runGuarded(
  sandbox: Sandbox,
  options: SandboxRunOptions,
  timeouts: AgentTimeouts,
  wallClockMinutes: number
) {
  try {
    const result = await sandbox.run({
      ...options,
      ...timeouts,
      signal: AbortSignal.timeout(wallClockMinutes * 60_000),
    })
    return { kind: "completed", result } as const
  } catch (error) {
    // sandbox.run rethrows the signal's reason, which AbortSignal.timeout sets to this.
    if (error instanceof DOMException && error.name === "TimeoutError") {
      await stopAgents(sandbox)
      return {
        kind: "timeout",
        reason: `wall-clock limit of ${wallClockMinutes} minutes reached`,
      } as const
    }
    if (!(error instanceof Error)) throw error
    // Sandcastle's errors arrive wrapped, named "(FiberFailure) AgentIdleTimeoutError".
    if (error.name.endsWith("AgentIdleTimeoutError")) {
      await stopAgents(sandbox)
      return { kind: "timeout", reason: error.message } as const
    }
    if (SUBSCRIPTION_LIMIT.test(error.message)) return { kind: "limit" } as const
    throw error
  }
}

// Sandcastle's default, which the implement prompt asks for.
const COMPLETION_SIGNAL = "<promise>COMPLETE</promise>"

// Sandcastle counts the signal anywhere in the output, so an agent that writes
// "I won't print <promise>COMPLETE</promise>" would count as done. Only a final
// line does here.
const endsWithCompletion = (stdout: string) => stdout.trimEnd().endsWith(COMPLETION_SIGNAL)

// The review prompt asks for the verdict block last, so its closing tag ends the
// reviewer run like the completion line ends the implementer's.
const VERDICT_END = "</verdict>"

// As with the completion line, Sandcastle stops the grace clock on a tag the
// reviewer only mentioned, so a review counts as finished only when the tag ends it.
const endsWithVerdict = (stdout: string) => stdout.trimEnd().endsWith(VERDICT_END)

// Sandcastle's idle and wall-clock errors carry no stdout, so a timed-out review is
// read back from its log file. The log holds the agent's text and tool calls, not
// the prompt, so the prompt's example verdicts can't be mistaken for a real one.
const readLog = (path: string) => readFile(path, "utf8").catch(() => "")

// The agent's closing words for the hand-over comment. A long output keeps its end.
const lastMessage = (stdout: string) => {
  const text = stdout.trimEnd()
  const message = (
    text.endsWith(COMPLETION_SIGNAL) ? text.slice(0, -COMPLETION_SIGNAL.length) : text
  ).trim()
  return message.length <= 2000 ? message : `…${message.slice(-2000)}`
}

const bulletList = (items: string[]) => items.map((item) => `- ${item}`).join("\n")

const reworkSection = ({ findings, previousFailure }: Rework) => {
  const parts: string[] = []
  if (findings.length > 0) {
    parts.push(
      "A review of your earlier attempt found these problems. The commits of that attempt are already on this branch. Fix exactly these, commit the fixes, and leave the rest alone:\n\n" +
        bulletList(findings)
    )
  }
  if (previousFailure) {
    parts.push(
      `Your previous attempt on this ticket did not pass the host's checks:\n\n${previousFailure}\n\n` +
        "Its commits, if it made any, are already on this branch. Find the cause and fix it. " +
        "Don't work around the check. If the ticket can't be done, explain why and end without the completion line."
    )
  }
  return parts.length === 0 ? "" : `# Rework\n\n${parts.join("\n\n")}`
}

const reviewScopeSection = (findings: string[]) =>
  findings.length === 0
    ? "This is the first review of the ticket. Review the whole diff."
    : "This is a re-review. An earlier review sent the ticket back with the findings below. Check only whether each of them is fixed. Report a finding that is still open as a hard finding again, word for word or sharpened. Don't add new hard findings. Anything else you notice goes into the notes.\n\n" +
      bulletList(findings)

// Sandcastle only substitutes {{KEY}} in prompt files, so inline prompts get plain
// string replacement here. Inline prompts also skip its `!`command`` expansion,
// which keeps issue text from running shell commands in the sandbox.
const renderPrompt = (
  template: string,
  { ticket, spec, baseSha }: TicketInput,
  extra: Record<string, string>
) => {
  // A lone issue is its own spec, so the prompt shouldn't show it twice.
  const standalone = ticket.number === spec.number
  const values: Record<string, string> = {
    TICKET_NUMBER: String(ticket.number),
    TICKET_TITLE: ticket.title,
    TICKET_BODY: ticket.body,
    SPEC_RELATION: standalone
      ? "It has no parent spec, so the ticket is its own spec."
      : `It is one slice of spec #${spec.number}.`,
    SPEC_SECTION: standalone ? "" : `# Spec #${spec.number}: ${spec.title}\n\n${spec.body}`,
    BASE_SHA: baseSha,
    ...extra,
  }
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match)
}

export function createSandcastleAgent({
  imageName,
  implementerModel,
  implementPrompt,
  reviewerModel,
  reviewPrompt,
  logDir,
  network,
  timeouts,
  implementerWallClockMinutes,
  reviewerWallClockMinutes,
}: SandcastleAgentOptions) {
  const sandboxProvider = docker({ imageName, network })

  return {
    openTicket: async (input) => {
      const { ticket, branch, baseSha, report } = input
      // One sandbox per ticket: rework continues on the same tree, and the
      // reviewer sees exactly what the implementer left behind.
      const sandbox = await createSandbox({
        branch,
        baseBranch: baseSha,
        sandbox: sandboxProvider,
        hooks,
      })
      let implementRuns = 0
      let reviewRuns = 0

      return {
        implement: async (rework) => {
          implementRuns += 1
          const logPath = join(logDir, `issue-${ticket.number}-implement-${implementRuns}.log`)
          report({ kind: "agentLog", path: resolve(logPath) })
          const run = await runGuarded(
            sandbox,
            {
              agent: claudeCode(implementerModel),
              prompt: renderPrompt(implementPrompt, input, { REWORK: reworkSection(rework) }),
              name: `implement #${ticket.number} (${implementRuns})`,
              logging: { type: "file", path: logPath },
            },
            timeouts,
            implementerWallClockMinutes
          )
          if (run.kind !== "completed") return run
          const agentMessage = lastMessage(run.result.stdout)
          if (!endsWithCompletion(run.result.stdout)) {
            // Claude Code can also exit cleanly with the limit message as its result.
            if (endsAtSubscriptionLimit(run.result.stdout)) return { kind: "limit" }
            return {
              kind: "failed",
              reason: "agent stopped without the completion signal",
              agentMessage,
            }
          }
          // Counted against the base rather than this run, so a retry after a
          // failed host check can land the commits of the run before it.
          const ahead = await sandbox.exec(`git rev-list --count ${baseSha}..HEAD`)
          if (ahead.exitCode !== 0) throw new Error(`git rev-list failed: ${ahead.stderr}`)
          if (Number(ahead.stdout.trim()) === 0) {
            return { kind: "failed", reason: "agent made no commits", agentMessage }
          }

          report({ kind: "checks" })
          const check = await runCheck(sandbox)
          if (check.problem !== undefined) {
            return { kind: "failed", reason: check.problem, agentMessage }
          }
          const tamper = await gatherTamperFacts(sandbox, baseSha)

          const head = await sandbox.exec("git rev-parse HEAD")
          if (head.exitCode !== 0) throw new Error(`git rev-parse HEAD failed: ${head.stderr}`)
          return {
            kind: "completed",
            headSha: head.stdout.trim(),
            gate: { report: check.report, tamper },
          } as const
        },

        review: async (findings) => {
          reviewRuns += 1
          const logPath = join(logDir, `issue-${ticket.number}-review-${reviewRuns}.log`)
          report({ kind: "agentLog", path: resolve(logPath) })
          const run = await runGuarded(
            sandbox,
            {
              agent: claudeCode(reviewerModel),
              prompt: renderPrompt(reviewPrompt, input, {
                INTEGRATION_BRANCH: integrationBranchName(input.spec.number),
                REVIEW_SCOPE: reviewScopeSection(findings),
              }),
              name: `review #${ticket.number} (${reviewRuns})`,
              logging: { type: "file", path: logPath },
              completionSignal: VERDICT_END,
            },
            timeouts,
            reviewerWallClockMinutes
          )
          if (run.kind === "limit") return run
          // The loop looks for a verdict in what the reviewer printed before the timeout.
          if (run.kind === "timeout") return { ...run, output: await readLog(logPath) }
          const output = run.result.stdout
          // Only without a verdict, since a review may well quote the limit message.
          if (!output.includes("<verdict>") && endsAtSubscriptionLimit(output)) {
            return { kind: "limit" }
          }
          // Also a run the completion grace cut off after an early mention of the tag.
          if (!endsWithVerdict(output)) {
            return {
              kind: "timeout",
              reason: `its output did not end with ${VERDICT_END}`,
              output,
            }
          }
          return { kind: "completed", output }
        },

        close: async () => {
          await sandbox.close()
        },
      }
    },
  } satisfies Agent
}
