// Everything a run can be tuned with. The loop in run-spec.ts never reads this
// directly; main.ts hands the relevant parts to the adapters.
export const config = {
  repository: { owner: "ms007", name: "mozaicon" },
  // GitHub Project "Mozaicon" (ms007/projects/1). Ids as listed in
  // docs/agents/issue-tracker.md; re-read with `gh project field-list 1 --owner ms007 --format json`.
  board: {
    projectId: "PVT_kwHOABuQO84BVaaS",
    statusFieldId: "PVTSSF_lAHOABuQO84BVaaSzhQ2Ys0",
    statusOptions: {
      todo: "7b80f62c",
      inProgress: "6d712bff",
      done: "dd0ef0b5",
    },
  },
  imageName: "sandcastle:mozaicon",
  logDir: ".sandcastle/logs",
  implementer: {
    model: "claude-opus-5-5",
    promptFile: ".sandcastle/prompts/implement.md",
    // Stops an agent that loops while still printing, which the idle timeout misses.
    wallClockMinutes: 60,
  },
  reviewer: {
    model: "claude-opus-5-5",
    promptFile: ".sandcastle/prompts/review.md",
    wallClockMinutes: 20,
  },
  // Apply to implementer and reviewer alike. An agent silent for idleSeconds is
  // stopped; one still running completionGraceSeconds after printing its
  // completion signal is cut off and counts as finished. The implementer's signal
  // is <promise>COMPLETE</promise>, the reviewer's the closing </verdict> tag.
  agentTimeouts: {
    idleSeconds: 900,
    completionGraceSeconds: 60,
  },
  // Implementer-plus-reviewer rounds per ticket before it goes to a human.
  // A timeout uses up a round like any other failure.
  maxAttempts: 3,
  // Docker network every sandbox of a run joins. A fixed name, so the next start
  // can remove what a killed run left behind.
  sandboxNetwork: "sandcastle-mozaicon",
} as const
