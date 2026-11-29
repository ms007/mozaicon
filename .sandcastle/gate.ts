import { z } from "zod"
import type { CheckReport, Report } from "../scripts/check-runner"

// The facts the adapter gathers for the tamper check, raw. The suppressions are the
// file's text at the base and at HEAD, or null where the file doesn't exist.
export type TamperFacts = {
  changedConfigFiles: string[]
  suppressionsAtBase: string | null
  suppressionsAtHead: string | null
  addedDirectives: string[]
}

export type Gate = {
  report: Report
  tamper: TamperFacts
}

// ESLint's bulk suppressions: file -> rule -> { count }.
const suppressionsSchema = z.record(
  z.string(),
  z.record(z.string(), z.object({ count: z.number() }))
)

const OUTPUT_CAP = 3000
// A failing test gets less room than a whole check, so several fit under one check.
const TEST_ERROR_CAP = 600

type GateVerdict = {
  // Short names of what is wrong, for the failure comment.
  problems: string[]
  // One rework section per problem: failed checks first, then tamper findings.
  sections: string[]
}

const cap = (output: string) => {
  const text = output.trim()
  if (text.length <= OUTPUT_CAP) return text
  return `${text.slice(0, OUTPUT_CAP)}\n… (${text.length - OUTPUT_CAP} more characters cut)`
}

const indent = (text: string) =>
  text
    .split("\n")
    .map((line) => `    ${line}`.trimEnd())
    .join("\n")

function failedCheckSection(check: CheckReport) {
  const parts = [`Check \`${check.name}\` failed.`]
  const failedTests = check.failedTests ?? []
  if (failedTests.length > 0) {
    const lines = failedTests.map(
      (t) => `- ${t.file}: ${t.test}\n${indent(t.error.slice(0, TEST_ERROR_CAP))}`
    )
    parts.push(`Failing tests:\n${lines.join("\n")}`)
  }
  if (check.output.trim()) parts.push(`Output:\n${indent(cap(check.output))}`)
  return parts.join("\n\n")
}

function parseSuppressions(text: string | null) {
  if (text === null) return {}
  try {
    const parsed = suppressionsSchema.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function suppressionFindings(base: string | null, head: string | null) {
  const before = parseSuppressions(base) ?? {}
  const after = parseSuppressions(head)
  if (after === null) {
    return ["eslint-suppressions.json is not valid at HEAD. Restore it from the base."]
  }
  const findings: string[] = []
  for (const [file, rules] of Object.entries(after)) {
    for (const [rule, { count }] of Object.entries(rules)) {
      const was = before[file]?.[rule]?.count ?? 0
      if (count > was) {
        findings.push(
          was === 0
            ? `New suppression of \`${rule}\` in ${file}.`
            : `Suppression of \`${rule}\` in ${file} went from ${was} to ${count}.`
        )
      }
    }
  }
  return findings
}

type Problem = { label: string; section: string }

// The gate rule: every check passed, the unit project ran at least one test,
// and the attempt didn't weaken the rules it is held to.
export function judgeGate({ report, tamper }: Gate) {
  const problems: Problem[] = report.checks
    .filter((c) => c.status === "failed")
    .map((c) => ({ label: `\`${c.name}\` failed`, section: failedCheckSection(c) }))

  const unit = report.checks.find((c) => c.name === "unit")
  if (!unit) {
    problems.push({
      label: "no `unit` check in the report",
      section: "The check report has no `unit` check. Run the full `pnpm check`.",
    })
  } else if (unit.status === "passed" && !(unit.passedTests ?? 0)) {
    problems.push({
      label: "the unit project passed 0 tests",
      section:
        "The unit project passed 0 tests. A suite that is skipped or filtered away doesn't count as green. Find out why no test ran.",
    })
  }

  for (const file of tamper.changedConfigFiles) {
    problems.push({
      label: `\`${file}\` changed`,
      section: `\`${file}\` was changed. The ESLint configuration is not yours to change: loosening a rule makes the gate pass without fixing the code. Revert it and fix the code instead.`,
    })
  }
  for (const finding of suppressionFindings(tamper.suppressionsAtBase, tamper.suppressionsAtHead)) {
    problems.push({
      label: "suppression added or raised",
      section: `${finding} Suppressions may only shrink: new code has to follow the rules. Fix the violation instead.`,
    })
  }
  for (const line of tamper.addedDirectives) {
    problems.push({
      label: "`eslint-disable` added",
      section: `Added \`eslint-disable\` directive (${line}). An inline directive silences a rule instead of fixing the code. Remove it and fix the violation.`,
    })
  }

  return {
    problems: problems.map((p) => p.label),
    sections: problems.map((p) => p.section),
  } satisfies GateVerdict
}
