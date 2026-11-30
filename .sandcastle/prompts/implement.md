# Task

Implement ticket #{{TICKET_NUMBER}} in this repository. {{SPEC_RELATION}}

You run unattended in a sandbox. Nobody will answer questions, so never stop to ask one. Where a skill tells you to confirm something with the user, decide yourself from the ticket, the spec and the repo's docs, and note the decision in your commit message.

You have no GitHub access. Everything you need about the ticket and the spec is below. Don't try to read or change issues.

# How to work

1. Read `CLAUDE.md` and `docs/glossary.md`, then the deep-dives that `CLAUDE.md` lists under Required Reading for the area the ticket touches.
2. Build the ticket test-first with the `tdd` skill (`.claude/skills/tdd/SKILL.md`). The seams are the ones the spec's testing decisions name. If the spec names none, test at the public entry point of the module you change.
3. Run `pnpm check` until it passes. Run it in the foreground with a Bash timeout of 600000 ms. It runs typecheck, lint, the Prettier check, the unit tests and the tooling tests, and runs all of them even when one fails. While you iterate, `pnpm check:scoped <files>` is faster.
4. The sandbox has no browser. Don't run `pnpm test:e2e`, the `storybook` Vitest project or `pnpm storybook`. If the ticket asks for a Playwright or visual test, write it, say in your last message that it never ran, and leave the rest of the ticket complete.
5. The host reruns `pnpm check` after you finish and rejects the attempt if anything fails or the unit project passes zero tests. It also rejects an attempt that weakens the checks. These files define them and are not yours to change:
   - in any folder, `eslint.config.js`, every `tsconfig*.json`, `vitest.config.*`, `playwright.config.*`, `.prettierrc*`, `prettier.config.*` and `.prettierignore`
   - the check scripts `scripts/check*`
   - the hooks under `.husky/`
   - the CI workflows under `.github/workflows/`
   - the `scripts` and `prettier` fields of `package.json`. Adding or updating a dependency is fine.

   The host also rejects an attempt that adds a suppression or raises a suppression count in `eslint-suppressions.json`, or adds an `eslint-disable` directive. Fix the code instead. If an exception seems justified, end without the completion line and explain why.
6. Commit your work on the current branch with a short, lower-case commit message in the style of `git log`. A pre-commit hook runs ESLint and the Prettier check on the staged files and refuses the commit if they fail. Fix the files and commit again, never with `--no-verify`. Don't push, don't switch branches, and don't rewrite commits that were there before you started.
7. When every acceptance criterion of the ticket is met and committed, print `<promise>COMPLETE</promise>` as the last line of your output. The runner treats that text as "done" wherever it appears, so never write it anywhere else, not even to say that you won't print it. If you can't finish the ticket, explain why in your last message and end without it. A human reads that message.

{{REWORK}}

# Ticket #{{TICKET_NUMBER}}: {{TICKET_TITLE}}

{{TICKET_BODY}}

{{SPEC_SECTION}}
