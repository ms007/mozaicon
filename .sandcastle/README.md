# Spec runner

Works through the sub-issues of a spec issue unattended, one ticket at a time, and lands every approved ticket on a local integration branch `spec/<number>`. An issue without sub-issues runs as a single ticket.

## Running it

Once per machine:

1. Docker is running.
2. Build the sandbox image with `pnpm sandcastle:build-image`. Rebuild after every change to `Dockerfile`.
3. Copy `.env.example` to `.env` and fill in `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`. Paste the token on one line. A token with a line break or space in it makes every agent fail with "Not logged in". Sandcastle passes every key in that file into the sandbox, so it must hold no `GH_TOKEN` and no other GitHub variable.
4. `gh auth status` shows the `repo` and `project` scopes.

Then start a run with the number of the spec issue, or of a single issue without sub-issues:

```sh
pnpm sandcastle <issue-number>
```

A run does this:

- It orders the spec's sub-issues by their native blocking edges and works the open ones one after another. Closed sub-issues count as done, so a rerun picks up where the last run stopped.
- An issue without sub-issues is its own spec and its only ticket. It goes through the same steps and lands on `spec/<number>`. The prompts then leave out the spec section. Like blockers outside a spec, its blockers don't stop the run.
- Every ticket gets a branch `sandcastle/issue-<n>` and its own Docker sandbox. An Opus implementer builds it, an Opus reviewer checks it, for at most three attempts.
- After every implementer attempt that ends with the completion line and has commits, the host runs `pnpm check --report` in the sandbox and the loop judges the result. An attempt passes only when every check passed, the unit project passed at least one test, no file that defines the checks changed, the `scripts` and `prettier` fields of `package.json` are unchanged (dependencies may change), no suppression in `eslint-suppressions.json` was added or raised (a lower count passes), and no `eslint-disable` directive was added. The files that define the checks are `eslint.config.js` and every `tsconfig*.json`, `vitest.config.*`, `playwright.config.*`, `.prettierrc*`, `prettier.config.*` and `.prettierignore` in any folder, plus the check scripts `scripts/check*`, the hooks under `.husky/` and the workflows under `.github/workflows/` at the root. Deleted or skipped tests stay out of the gate on purpose, because telling a test that left with its feature from one that hid a failure needs judgement. The reviewer sends those back. Otherwise the next attempt's rework section lists each failed check with its output capped at about 3000 characters, failing Vitest tests by file, name and error, and each tamper finding with the reason. A ticket that runs out of attempts gets a comment that names the checks still failing.
- A review ends a short grace period (`completionGraceSeconds`) after the reviewer prints the closing `</verdict>` tag, so a reviewer that hangs after its verdict doesn't wait for the idle timeout. It counts as a completed review only when `</verdict>` ends its output. A review that doesn't end on the tag, or that hits the idle or wall-clock limit, is a timeout. For a timeout the adapter hands the loop what the reviewer printed, read from the review's log file, and the loop looks for a verdict in it. A valid verdict counts like one from a completed review: its notes are posted, approved lands the ticket, rework hands the findings to the implementer. Without a valid verdict the review counts as timed out and uses up an attempt. The subscription limit is checked before the verdict.
- An approved ticket is fast-forwarded onto `spec/<number>`, closed and moved to Done. A ticket that runs out of attempts goes back to Todo with the `ready-for-human` label and a comment. Tickets that depend on it are skipped.
- At the end the run prints a summary and posts it on the spec issue.
- It never pushes and never touches your checkout. Rebase `spec/<number>` onto `main` if the summary asks for it, then fast-forward `main` and push yourself.

`pnpm sandcastle:status` shows where the latest run stands: the steps so far with their durations, the tail of the current log, the containers and the agents in each sandbox. Pass a spec number to pick that spec's latest run. Use it instead of digging through `.sandcastle/logs/` by hand.

Each run also keeps `status.json` in its log directory, described below.

Ctrl+C is safe. The run removes its containers, puts the current ticket back on Todo, and the next run starts that ticket on a fresh branch. Each run writes its logs to `.sandcastle/logs/`, which git ignores.

## status.json

The run rewrites `.sandcastle/logs/spec-<N>-<ts>/status.json` on every state change, for tools that follow a run from outside, such as a desktop widget. Every write goes to a temp file first and is then renamed, so a reader never sees half a file. Nothing is written until the spec is loaded.

- `schemaVersion` is 1. It goes up with any change an existing reader would misread.
- `seq` counts the writes, `updatedAt` is the time of the last one.
- `runner` holds the pid and start time of the process. When the pid is gone and `result` is still `null`, the run died without finishing.
- `spec` and every entry in `tickets` carry number, title and issue URL. The tickets come in run order, each with `state`: `pending`, `active`, `landed`, `failed`, `skipped`, `notStarted` (after the subscription limit) or `alreadyDone`.
- `active` is the running ticket or `null`. It holds `phase` (`setup`, `implementing`, `checks`, `reviewing`, `landing`), the loop's `attempt` out of `maxAttempts`, `phaseStartedAt`, and `logPath`, the absolute path of the agent's log while an agent runs. The log's mtime tells when the agent last wrote.
- `result` is `null` while the run goes on. At the end it holds `kind` (`finished`, `limit`, `error` or `aborted`), `endedAt`, the error `message`, and for a finished or limited run a `summary` with the ticket numbers per outcome and `rebaseNeeded`.

The loop emits the events through the `status` adapter, and `run-status.ts` folds them into the file. The agent adapter reports the log path and the start of the check gate through `report`. `main.ts` adds `error` and `aborted`.

## Configuration

Everything tunable sits in `config.ts`.

| Key                                    | Default                              | What it does                                                     |
| -------------------------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `implementer.model`, `reviewer.model`  | `claude-opus-5-5`, `claude-opus-5-5` | Model per role                                                   |
| `implementer.wallClockMinutes`         | 60                                   | Hard limit per implementer attempt                               |
| `reviewer.wallClockMinutes`            | 20                                   | Hard limit per review                                            |
| `agentTimeouts.idleSeconds`            | 900                                  | Stops an agent that prints nothing for this long                 |
| `agentTimeouts.completionGraceSeconds` | 60                                   | Cuts off an agent that keeps running after its completion signal |
| `maxAttempts`                          | 3                                    | Attempts per ticket before it goes to a human                    |
| `board`                                |                                      | Project and status field ids from `docs/agents/issue-tracker.md` |
| `sandboxNetwork`                       | `sandcastle-mozaicon`                | Docker network of the run, used to find and remove its sandboxes |

The prompts live in `prompts/implement.md` and `prompts/review.md`. The run reads them once at start.

The review prompt tells the reviewer that the gate passed for the commit under review and what it covers: typecheck, lint, the Prettier check, the unit tests, the tooling tests and the tamper facts. The reviewer and every sub-agent it starts read the diff and the code. They don't run checks or the suite, don't check out other commits and don't report what the gate checks. The one exception: the reviewer may run the test files the diff adds or changes once against the base sha, in a worktree it removes afterwards, to see that they fail there. Only those files, in the unit project, not the suite. The sandbox has no browser, so Playwright specs and Storybook stories never run there. The reviewer judges them by reading.

On tests the reviewer looks for the test that covers each acceptance criterion of the ticket and each testing decision of the spec. A missing one is a hard finding, and so is new logic without tests. So is a test that was removed, skipped or weakened without the ticket asking for it, which `CLAUDE.md` forbids under Testing Strategy. A new component without a test file of its own is not a hard finding by itself, since `CLAUDE.md` asks to test at the layer where the logic lives.

## Files

| File              | Role                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `main.ts`         | Entry point, signal handling, wiring                                                                                           |
| `run-spec.ts`     | The orchestration loop, tested in `run-spec.test.ts` through fake adapters                                                     |
| `agent.ts`        | Sandcastle adapter: sandbox per ticket, implementer and reviewer runs, runs `pnpm check` and gathers tamper facts              |
| `tracker.ts`      | GitHub adapter on top of `gh`                                                                                                  |
| `git.ts`          | Git adapter, refs only                                                                                                         |
| `run-network.ts`  | The run's Docker network and the removal of every container on it                                                              |
| `gate.ts`         | The check report and tamper facts the adapter hands over, and the loop's judgement of them (tested through `run-spec.test.ts`) |
| `tamper-facts.ts` | Turns the git output `agent.ts` gathers into tamper facts. Tested in `tamper-facts.test.ts`                                    |
| `verdict.ts`      | Parses the reviewer's verdict block                                                                                            |
| `run-status.ts`   | Folds the loop's status events into `status.json` and writes it. Tested in `run-status.test.ts` and through `run-spec.test.ts` |
| `status.ts`       | Formats a run's status. Tested in `status.test.ts`; `show-status.ts` gathers the data and prints it                            |
| `TESTING.md`      | Manual test guide for the real adapters                                                                                        |

## Workarounds for Sandcastle 0.12.0

Some code exists only because of how Sandcastle 0.12.0 behaves. After upgrading `@ai-hero/sandcastle`, check each entry. Drop the workaround if the new version behaves, keep it otherwise.

**Sandbox hooks run in parallel.** All `onSandboxReady` commands start at once. Today there is one, `pnpm install --frozen-lockfile`. A second command that needs `node_modules` has to share that command with `&&`.

**A stopped agent keeps running.** After the wall-clock abort or an idle timeout, `sandbox.run` returns, but the `claude` process stays alive in the container and works next to the next attempt. `stopAgents` in `agent.ts` kills it. To check, comment out the call and run step 3 of the wall-clock test in `TESTING.md`.

**A timer outlives an idle timeout.** The idle warning timer keeps running after the timeout and holds the process open once the run is done. The final `process.exit()` in `main.ts` ends it. To check, remove that line, run the idle timeout test and see whether the process exits on its own.

**The completion line matches anywhere.** Sandcastle counts `<promise>COMPLETE</promise>` as done wherever it appears, also in "I won't print `<promise>COMPLETE</promise>`". `endsWithCompletion` in `agent.ts` only accepts it as the last line. Keep it unless Sandcastle gets an option for that. It costs nothing.

**The verdict tag matches anywhere.** The reviewer passes `</verdict>` as its completion signal, and Sandcastle cuts the run off after the grace even when the tag only appeared early. `endsWithVerdict` in `agent.ts` counts such a run as a timeout, and the loop takes a verdict from it only if one was printed in full. Keep it for the same reason as `endsWithCompletion`.

**Timeouts carry no output.** Sandcastle's idle timeout and the wall-clock abort reject without the agent's stdout. A timed-out review is read back from its log file, which holds the agent's text but not the prompt. To check, run "Reviewer completion" in `TESTING.md`.

**Signals don't stop containers.** On SIGINT Sandcastle only prints "Worktree preserved", and the sandbox container and its agent keep running. The signal handler in `main.ts` removes every container on the run's network through `run-network.ts`. To check, run "After Ctrl+C" under container cleanup in `TESTING.md`.

**Errors arrive wrapped.** An idle timeout rejects with an Effect `FiberFailure` named `(FiberFailure) AgentIdleTimeoutError`, not with an exported error class. `runGuarded` in `agent.ts` matches on that name. To check, run the idle timeout test. The failure comment must say "timed out", and the run must carry on.

Two more things sit outside this repo:

- **The `tsx` CLI** kills its child on Ctrl+C before the signal handler is done, which left the current ticket In Progress. The package script therefore runs `node --import tsx`.
- **Claude Code's limit message.** `SUBSCRIPTION_LIMIT` in `agent.ts` matches the wordings known today. A new wording turns a subscription limit into an ordinary failed attempt.

## What to test after a change

The loop tests cover `run-spec.ts`. Everything else needs the manual guide, but rarely all of it.

| Change                            | Sections of `TESTING.md`                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| Sandcastle upgrade                | Happy path, Container cleanup, Timeouts, Reviewer completion, plus the workaround checks above   |
| `Dockerfile` or sandbox hooks     | Happy path, Check gate, No GitHub inside the sandbox                                             |
| Prompts                           | Happy path, Check gate, Review rework, Failed ticket with a dependent and an independent sibling |
| Reviewer completion in `agent.ts` | Reviewer completion                                                                              |
| Timeouts in `config.ts`           | Timeouts                                                                                         |
| `tracker.ts` or board ids         | Board, Summary comment                                                                           |
| `run-network.ts`                  | Container cleanup                                                                                |
| Signal handling in `main.ts`      | Restart after a killed run, Container cleanup                                                    |
| `agent.ts` check or tamper facts  | Check gate                                                                                       |
| `run-spec.ts` only                | Vitest, plus one Happy path run                                                                  |
| `run-status.ts` or status events  | Vitest, plus one Happy path run while watching `status.json`                                     |
