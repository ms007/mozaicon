import { execFile, execFileSync } from "node:child_process"
import { promisify } from "node:util"

const execFileP = promisify(execFile)

// For expected misses, such as a network that doesn't exist yet.
const tryDocker = async (...args: string[]) => {
  try {
    const { stdout } = await execFileP("docker", args, { encoding: "utf8" })
    return stdout.trim()
  } catch {
    return null
  }
}

// Every sandbox of a run sits on one Docker network with a fixed name, so the
// next start and the signal handler can find and remove what a run left behind.
// Removing a sandbox container also stops its agent, which a killed host
// process leaves running otherwise.
export function createRunNetwork(network: string) {
  const listArgs = ["ps", "--all", "--quiet", "--filter", `network=${network}`]

  const removeRunContainers = async () => {
    const ids = (await tryDocker(...listArgs))?.split("\n").filter(Boolean) ?? []
    if (ids.length > 0) await tryDocker("rm", "--force", ...ids)
  }

  return {
    network,

    start: async () => {
      // A killed run never reached its cleanup.
      await removeRunContainers()
      if ((await tryDocker("network", "inspect", network)) === null) {
        await execFileP("docker", ["network", "create", network])
      }
    },

    stop: removeRunContainers,

    // For signal handlers, where an async cleanup would race process.exit.
    stopSync: () => {
      try {
        const ids = execFileSync("docker", listArgs, { encoding: "utf8" })
          .split("\n")
          .filter(Boolean)
        if (ids.length > 0) execFileSync("docker", ["rm", "--force", ...ids], { stdio: "ignore" })
      } catch {
        // Already gone.
      }
    },
  }
}
