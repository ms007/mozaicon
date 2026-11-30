// Pure helpers the adapter uses to turn git output into TamperFacts.

// The files that define the checks, which the agent may not touch. Config files
// count in any folder, because a nested one changes how the tools treat that folder.
// Scripts, hooks and workflows only take effect at the root.
const PROTECTED_PATHS = [
  /(?:^|\/)eslint\.config\.js$/,
  /(?:^|\/)tsconfig(?:\.[\w-]+)?\.json$/,
  /(?:^|\/)(?:vitest|playwright)\.config\.[cm]?[jt]s$/,
  /(?:^|\/)\.prettier(?:rc(?:\.[\w]+)?|ignore)$/,
  /(?:^|\/)prettier\.config\.[cm]?[jt]s$/,
  /^scripts\/check[\w.-]*$/,
  /^\.husky\//,
  /^\.github\/workflows\//,
]
// Only code can carry a directive ESLint honours, so prose and JSON mentioning it don't count.
const CODE_FILE = /\.[cm]?[jt]sx?$/
const DIRECTIVE = /(?:\/\/|\/\*)\s*eslint-disable/

// Splits a zero-context diff into the "+" lines per file, so every one is an added line.
function addedLinesByFile(diff: string) {
  const added = new Map<string, string[]>()
  let file = ""
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) file = line.slice(4).replace(/^b\//, "")
    else if (line.startsWith("+")) added.set(file, [...(added.get(file) ?? []), line])
  }
  return added
}

export function changedProtectedFiles(names: string[]) {
  return names.filter((name) => PROTECTED_PATHS.some((path) => path.test(name)))
}

// `eslint-disable` directives the diff adds, as "path: line".
export function addedDirectives(diff: string) {
  return [...addedLinesByFile(diff)]
    .filter(([file]) => CODE_FILE.test(file))
    .flatMap(([file, lines]) =>
      lines.filter((line) => DIRECTIVE.test(line)).map((line) => `${file}: ${line.slice(1).trim()}`)
    )
}
