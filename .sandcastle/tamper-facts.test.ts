import { describe, expect, it } from "vitest"
import { addedDirectives, changedProtectedFiles } from "./tamper-facts"

const diffOf = (file: string, ...added: string[]) =>
  [`--- a/${file}`, `+++ b/${file}`, "@@ -1,0 +1 @@", ...added.map((l) => `+${l}`)].join("\n")

describe("changedProtectedFiles", () => {
  it.each([
    ["the ESLint config", "eslint.config.js"],
    ["the root TypeScript config", "tsconfig.json"],
    ["the app TypeScript config", "tsconfig.app.json"],
    ["the node TypeScript config", "tsconfig.node.json"],
    ["the Vitest config", "vitest.config.ts"],
    ["the Playwright config", "playwright.config.ts"],
    ["the check script", "scripts/check.ts"],
    ["the check runner", "scripts/check-runner.ts"],
    ["the scoped check script", "scripts/check-scoped.sh"],
    ["the Prettier config", ".prettierrc.json"],
    ["the Prettier ignore file", ".prettierignore"],
    ["a hook", ".husky/pre-push"],
    ["a CI workflow", ".github/workflows/ci.yml"],
  ])("reports %s", (_kind, name) => {
    expect(changedProtectedFiles([name, "src/App.tsx"])).toEqual([name])
  })

  it("finds the config files in subfolders too", () => {
    const names = [
      "packages/ui/eslint.config.js",
      ".sandcastle/tsconfig.json",
      "packages/ui/vitest.config.ts",
      "packages/ui/playwright.config.ts",
      "packages/ui/.prettierrc",
      "packages/ui/.prettierignore",
    ]

    expect(changedProtectedFiles(names)).toEqual(names)
  })

  it("ignores files that only look like protected ones", () => {
    const names = [
      "docs/eslint.config.js.md",
      "my-eslint.config.json",
      "src/tsconfig-helpers.ts",
      "src/lib/vitest.config.test.ts",
      "src/features/export/checkout.ts",
      "docs/scripts/check.ts",
      "scripts/og/render.ts",
      "docs/.husky/pre-push",
      "src/husky/pre-push",
      ".github/ISSUE_TEMPLATE/bug.md",
      "docs/.github/workflows/ci.yml",
      "docs/prettierrc-notes.md",
      "package.json",
    ]

    expect(changedProtectedFiles(names)).toEqual([])
  })
})

describe("addedDirectives", () => {
  it("finds line and block directives in code files", () => {
    const diff = [
      diffOf("app/a.ts", "// eslint-disable-next-line no-console", "console.log(1)"),
      diffOf("app/b.tsx", "{/* eslint-disable-line react/no-danger */}"),
    ].join("\n")

    expect(addedDirectives(diff)).toEqual([
      "app/a.ts: // eslint-disable-next-line no-console",
      "app/b.tsx: {/* eslint-disable-line react/no-danger */}",
    ])
  })

  it("ignores directives mentioned in prose, prompts and JSON", () => {
    const diff = [
      diffOf(".sandcastle/TESTING.md", "Add a `// eslint-disable` and check the attempt fails."),
      diffOf("eslint-suppressions.json", '"// eslint-disable": {}'),
    ].join("\n")

    expect(addedDirectives(diff)).toEqual([])
  })

  it("ignores the word in code when it isn't a comment", () => {
    const diff = diffOf("app/a.ts", 'const label = "eslint-disable added"')

    expect(addedDirectives(diff)).toEqual([])
  })
})
