import { describe, expect, it } from "vitest"
import { addedDirectives, changedConfigFiles } from "./tamper-facts"

const diffOf = (file: string, ...added: string[]) =>
  [`--- a/${file}`, `+++ b/${file}`, "@@ -1,0 +1 @@", ...added.map((l) => `+${l}`)].join("\n")

describe("changedConfigFiles", () => {
  it("finds the ESLint config in the root and in subfolders", () => {
    const names = ["eslint.config.js", "packages/ui/eslint.config.js", "src/App.tsx"]

    expect(changedConfigFiles(names)).toEqual(["eslint.config.js", "packages/ui/eslint.config.js"])
  })

  it("ignores files that only look like config", () => {
    expect(changedConfigFiles(["docs/eslint.config.js.md", "my-eslint.config.json"])).toEqual([])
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
