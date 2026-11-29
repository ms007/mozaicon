/* eslint-disable no-console */
import { mkdirSync, readFileSync } from "node:fs"
import { constants } from "node:os"
import { join } from "node:path"
import { createSandcastleAgent } from "./agent"
import { config } from "./config"
import { gitAdapter } from "./git"
import { createRunNetwork } from "./run-network"
import { type Tracker, formatSummary, runSpec } from "./run-spec"
import { createStatusFile } from "./run-status"
import { createGhTracker } from "./tracker"

const specNumber = Number(process.argv[2])
if (!Number.isInteger(specNumber) || specNumber <= 0) {
  console.error("Usage: pnpm sandcastle <issue-number>")
  process.exit(2)
}

// Read once so switching branches in the checkout mid-run can't change later prompts.
const implementPrompt = readFileSync(config.implementer.promptFile, "utf8")
const reviewPrompt = readFileSync(config.reviewer.promptFile, "utf8")

const runId = new Date().toISOString().replace(/[:.]/g, "-")
const logDir = join(config.logDir, `spec-${specNumber}-${runId}`)
mkdirSync(logDir, { recursive: true })

// Next to the logs, so it shares their lifetime and their .gitignore entry.
const status = createStatusFile({
  path: join(logDir, "status.json"),
  repository: config.repository,
  pid: process.pid,
  startedAt: new Date(),
})

const runNetwork = createRunNetwork(config.sandboxNetwork)
const ghTracker = createGhTracker(config.repository, config.board)

// The ticket the board shows as In Progress, so a signal can hand it back.
let ticketInProgress: number | null = null
const tracker: Tracker = {
  ...ghTracker,
  setStatus: async (number, status) => {
    await ghTracker.setStatus(number, status)
    if (status === "inProgress") ticketInProgress = number
    else if (number === ticketInProgress) ticketInProgress = null
  },
}

// finally doesn't run when a signal ends the process. Everything here is sync:
// Sandcastle's own handler calls process.exit right after this one.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    // First, so the agent stops spending the subscription.
    runNetwork.stopSync()
    try {
      status.emit({ kind: "runEnded", result: "aborted" })
    } catch (error) {
      console.error(`Could not write the run status: ${String(error)}`)
    }
    if (ticketInProgress !== null) {
      try {
        ghTracker.releaseSync(ticketInProgress)
      } catch (error) {
        console.error(`Could not put #${ticketInProgress} back on Todo: ${String(error)}`)
      }
    }
    process.exit(128 + constants.signals[signal])
  })
}

try {
  await runNetwork.start()
  const summary = await runSpec(
    specNumber,
    {
      tracker,
      git: gitAdapter,
      status,
      agent: createSandcastleAgent({
        imageName: config.imageName,
        implementerModel: config.implementer.model,
        implementPrompt,
        reviewerModel: config.reviewer.model,
        reviewPrompt,
        logDir,
        network: runNetwork.network,
        timeouts: {
          idleTimeoutSeconds: config.agentTimeouts.idleSeconds,
          completionTimeoutSeconds: config.agentTimeouts.completionGraceSeconds,
        },
        implementerWallClockMinutes: config.implementer.wallClockMinutes,
        reviewerWallClockMinutes: config.reviewer.wallClockMinutes,
      }),
    },
    { maxAttempts: config.maxAttempts }
  )

  console.log(formatSummary(specNumber, summary))
  console.log(`Logs: ${logDir}`)
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  status.emit({ kind: "runEnded", result: "error", message })
  console.error(message)
  console.error(`Logs: ${logDir}`)
  process.exitCode = 1
} finally {
  await runNetwork.stop()
}

// Sandcastle 0.12.0 keeps its idle-warning timer running after an idle timeout,
// which would hold the process open forever once the run is done.
process.exit()
