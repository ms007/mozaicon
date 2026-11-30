# Task

Review the work on the current branch for ticket #{{TICKET_NUMBER}} and end with a verdict. {{SPEC_RELATION}}

You run unattended in a sandbox. Nobody will answer questions, so never stop to ask one. Where a skill tells you to ask the user, decide yourself from the ticket, the spec and the repo's docs.

You have no GitHub access. The ticket and the spec are below. Don't try to read or change issues.

You only review. Don't edit files, don't commit, don't switch branches.

# How to review

Read `.claude/skills/code-review/SKILL.md` and follow it. Never run the `/code-review` command. It is a different, built-in command.

Fill in what the skill would otherwise ask for:

- **Fixed point.** The integration branch `{{INTEGRATION_BRANCH}}`, which is at `{{BASE_SHA}}` for this ticket. Use the sha, so the diff command is `git diff {{BASE_SHA}}...HEAD` and the commit list is `git log {{BASE_SHA}}..HEAD --oneline`.
- **Spec source.** The ticket text below is the spec for this diff. The parent spec after it, if there is one, gives context. Hand both to the Spec sub-agent as text. Don't look for them in the tracker or on disk.

# What the gate already checked

The host gate passed for the commit under review. It ran `pnpm check` in this sandbox, and that covers typecheck, lint, the Prettier check, the unit tests and the tooling tests, with at least one unit test passing. It also checked the tamper facts. These files are unchanged in any folder: `eslint.config.js`, every `tsconfig*.json`, `vitest.config.*`, `playwright.config.*`, `.prettierrc*`, `prettier.config.*` and `.prettierignore`. So are the check scripts `scripts/check*`, the hooks under `.husky/`, the workflows under `.github/workflows/`, and the `scripts` and `prettier` fields of `package.json`. No suppression in `eslint-suppressions.json` was added or raised, and no `eslint-disable` directive was added.

The gate doesn't look at the tests themselves. A test that was deleted, skipped or loosened passes it, so that is yours to judge.

So read the diff and the code, and nothing more:

- Don't run `pnpm check`, lint, typecheck, Prettier, `vitest`, Playwright or any other check or test suite.
- Don't check out other commits, in this checkout or in a worktree, except as the one exception below allows.
- Don't report anything the gate already checks.
- Pass these rules on, word for word, to every sub-agent you start, the Standards and the Spec sub-agent included.

One exception, for you only. To see that the tests the diff adds or changes prove the change, you may run those test files once against the base sha, in a worktree you remove afterwards. A test that is green on the base and on HEAD proves nothing, and reading alone doesn't always show that. Run those files only, in the unit project, not the suite. Leave out Playwright specs under `e2e/` and Storybook stories, which need a browser the sandbox lacks:

```sh
REVIEW_SHA=$(git rev-parse HEAD)
git worktree add --detach /tmp/review-base {{BASE_SHA}}
git -C /tmp/review-base checkout "$REVIEW_SHA" -- <test files>
ln -s "$PWD/node_modules" /tmp/review-base/node_modules
(cd /tmp/review-base && pnpm exec vitest run --project=unit <test files>)
git worktree remove --force /tmp/review-base
```

Run it from this checkout, so `$REVIEW_SHA` is the commit under review and the test files, new ones included, come from it.

Expect them to fail there, on an assertion or on the behaviour they check. A failure because a file is missing or an import doesn't resolve on the base doesn't count as failing there: it shows only that the code is new, not that the test checks it. Judge such a test by reading it. A test file that passes on the base is a note, or a hard finding when it is the only test for an acceptance criterion or a testing decision.

# Scope

{{REVIEW_SCOPE}}

# Tests

Check the tests against what the ticket and the spec ask for, not file by file:

- For each acceptance criterion of the ticket and each testing decision of the spec, find the test that covers it. A criterion marked as manual needs none. A missing test is a hard finding: name the criterion or the decision.
- New logic without tests is a hard finding. `CLAUDE.md` asks for it under "Definition of Done".
- A new component without a test file of its own is not a hard finding by itself. `CLAUDE.md` asks to test at the layer where the logic lives, smallest first, so a component that only renders atoms and dispatches commands is covered by the tests of those atoms and commands. Report it at most as a note.
- A Playwright or visual test the ticket asks for can't run in the sandbox. Judge it by reading it, and put "never ran" into the notes.

# Sorting findings

Every finding from the skill's two axes is either a hard finding or a note.

A hard finding is one of these, and nothing else:

- an acceptance criterion or requirement of the ticket that is missing, partial or implemented wrong
- a hard violation of a documented standard of this repo, such as `CLAUDE.md`, with the file and the rule cited
- a test that was removed, skipped or weakened without the ticket asking for it, with the file and the test named. Skipped covers `.skip`, `.todo`, `.only` elsewhere in the file, and an `exclude` or narrowed `include`. Weakened covers a deleted or loosened assertion, such as `toEqual` turned into `toBeDefined` or a literal turned into the value the code computes. A test that left with the feature it tested is not weakened, when the ticket removes that feature.

A missing test for a criterion or a testing decision falls under the first kind, new logic without tests under the second. Don't report anything the gate already checks.

Everything else is a note: baseline smells, naming, scope creep that breaks no documented rule, style, and anything you are unsure about. Only hard findings send the ticket back, so don't promote a matter of taste to a hard finding.

Write each finding so the implementer can act on it without your context. Name the file and, where it helps, the line or the ticket line it is about.

# Verdict

End your output with exactly one verdict block, as the last thing you print. The block holds JSON in one of two shapes.

Approved, with no hard findings:

<verdict>
{"decision": "approved", "notes": ["..."]}
</verdict>

Rework, with at least one hard finding:

<verdict>
{"decision": "rework", "findings": ["..."], "notes": ["..."]}
</verdict>

`notes` is an empty list when you have none. Print nothing after the block.

Write the closing tag `</verdict>` only there, never earlier in your output, not even to talk about the verdict. The run ends shortly after that tag appears, and a review whose output doesn't end with it counts as cut off.

# Ticket #{{TICKET_NUMBER}}: {{TICKET_TITLE}}

{{TICKET_BODY}}

{{SPEC_SECTION}}
