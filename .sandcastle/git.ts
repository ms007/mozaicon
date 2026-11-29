import { execFile } from "node:child_process"
import { promisify } from "node:util"
import type { Git } from "./run-spec"

const execFileP = promisify(execFile)

const git = async (...args: string[]) => {
  const { stdout } = await execFileP("git", args, { encoding: "utf8" })
  return stdout.trim()
}

// For expected misses (a branch that doesn't exist yet, a rejected update-ref).
const tryGit = async (...args: string[]) => {
  try {
    return await git(...args)
  } catch {
    return null
  }
}

const isAncestor = async (ancestor: string, descendant: string) =>
  (await tryGit("merge-base", "--is-ancestor", ancestor, descendant)) !== null

const resolveBranch = (branch: string) => tryGit("rev-parse", "--verify", `refs/heads/${branch}`)

async function worktreesWithBranch(branch: string) {
  const porcelain = await git("worktree", "list", "--porcelain")
  const paths: string[] = []
  let currentPath: string | null = null
  for (const line of porcelain.split("\n")) {
    if (line.startsWith("worktree ")) currentPath = line.slice("worktree ".length)
    if (line === `branch refs/heads/${branch}` && currentPath) paths.push(currentPath)
  }
  return paths
}

// Every operation works on refs only, so the developer's checkout and current
// branch are never touched.
export const gitAdapter: Git = {
  worktreesWithBranch,
  isAncestor,

  ensureIntegrationBranch: async (branch, from) => {
    const existing = await resolveBranch(branch)
    if (existing) return existing
    await git("branch", branch, from)
    return git("rev-parse", `refs/heads/${branch}`)
  },

  discardBranch: async (branch) => {
    for (const path of await worktreesWithBranch(branch)) {
      await git("worktree", "remove", "--force", path)
    }
    await git("worktree", "prune")
    if (await resolveBranch(branch)) await git("branch", "-D", branch)
  },

  fastForward: async (branch, expectedSha, newSha) => {
    if (!(await isAncestor(expectedSha, newSha))) {
      throw new Error(`${newSha} does not descend from ${expectedSha}; refusing to move ${branch}`)
    }
    // update-ref with an old value is git's atomic compare-and-set.
    if ((await tryGit("update-ref", `refs/heads/${branch}`, newSha, expectedSha)) !== null) {
      return { kind: "ok" }
    }
    return { kind: "moved", actualSha: (await resolveBranch(branch)) ?? "(deleted)" }
  },
}
