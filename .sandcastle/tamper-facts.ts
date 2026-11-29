// Pure helpers the adapter uses to turn git output into TamperFacts.

// The ESLint configuration the agent may not touch, in any folder.
const CONFIG_FILE = /(?:^|\/)eslint\.config\.js$/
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

export function changedConfigFiles(names: string[]) {
  return names.filter((name) => CONFIG_FILE.test(name))
}

// `eslint-disable` directives the diff adds, as "path: line".
export function addedDirectives(diff: string) {
  return [...addedLinesByFile(diff)]
    .filter(([file]) => CODE_FILE.test(file))
    .flatMap(([file, lines]) =>
      lines.filter((line) => DIRECTIVE.test(line)).map((line) => `${file}: ${line.slice(1).trim()}`)
    )
}
