import { execFile, execFileSync } from "node:child_process"
import { promisify } from "node:util"
import { z } from "zod"
import type { BoardStatus, Tracker } from "./run-spec"

const execFileP = promisify(execFile)

type Repository = {
  owner: string
  name: string
}

type Board = {
  projectId: string
  statusFieldId: string
  statusOptions: Record<BoardStatus, string>
}

const SPEC_QUERY = `
  query ($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      issue(number: $number) {
        number
        title
        body
        state
        subIssues(first: 100) {
          nodes {
            number
            title
            body
            state
            repository { nameWithOwner }
            blockedBy(first: 100) {
              nodes { number repository { nameWithOwner } }
            }
          }
        }
      }
    }
  }
`

const PROJECT_ITEMS_QUERY = `
  query ($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      issue(number: $number) {
        id
        projectItems(first: 100) {
          nodes { id project { id } }
        }
      }
    }
  }
`

const ADD_ITEM_MUTATION = `
  mutation ($projectId: ID!, $contentId: ID!) {
    addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
      item { id }
    }
  }
`

const SET_STATUS_MUTATION = `
  mutation ($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
    updateProjectV2ItemFieldValue(
      input: {
        projectId: $projectId
        itemId: $itemId
        fieldId: $fieldId
        value: { singleSelectOptionId: $optionId }
      }
    ) {
      projectV2Item { id }
    }
  }
`

const projectItemsResponseSchema = z.object({
  data: z.object({
    repository: z.object({
      issue: z
        .object({
          id: z.string(),
          projectItems: z.object({
            nodes: z.array(z.object({ id: z.string(), project: z.object({ id: z.string() }) })),
          }),
        })
        .nullable(),
    }),
  }),
})

const addItemResponseSchema = z.object({
  data: z.object({ addProjectV2ItemById: z.object({ item: z.object({ id: z.string() }) }) }),
})

const blockingResponseSchema = z.array(
  z.object({
    number: z.number(),
    state: z.enum(["open", "closed"]),
    repository_url: z.string(),
    // `blocked_by` counts open blockers only.
    issue_dependencies_summary: z.object({ blocked_by: z.number() }),
  })
)

const issueRefSchema = z.object({
  number: z.number(),
  repository: z.object({ nameWithOwner: z.string() }),
})

type IssueRef = z.infer<typeof issueRefSchema>

const specResponseSchema = z.object({
  data: z.object({
    repository: z.object({
      issue: z
        .object({
          number: z.number(),
          title: z.string(),
          body: z.string(),
          state: z.enum(["OPEN", "CLOSED"]),
          subIssues: z.object({
            nodes: z.array(
              issueRefSchema.extend({
                title: z.string(),
                body: z.string(),
                state: z.enum(["OPEN", "CLOSED"]),
                blockedBy: z.object({ nodes: z.array(issueRefSchema) }),
              })
            ),
          }),
        })
        .nullable(),
    }),
  }),
})

const GH_OPTIONS = { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 } as const

const gh = async (...args: string[]) => {
  const { stdout } = await execFileP("gh", args, GH_OPTIONS)
  return stdout
}

// Strings go as `-f`, numbers as `-F` so they arrive as Int.
const graphqlArgs = (query: string, variables: Record<string, string | number>) => [
  "api",
  "graphql",
  "-f",
  `query=${query}`,
  ...Object.entries(variables).flatMap(([key, value]) => [
    typeof value === "number" ? "-F" : "-f",
    `${key}=${value}`,
  ]),
]

const graphql = async (query: string, variables: Record<string, string | number>) =>
  JSON.parse(await gh(...graphqlArgs(query, variables)))

const graphqlSync = (query: string, variables: Record<string, string | number>) =>
  JSON.parse(execFileSync("gh", graphqlArgs(query, variables), GH_OPTIONS))

// Talks to GitHub through the developer's `gh` login. Only the host process uses
// this; the sandbox never sees a GitHub token.
export function createGhTracker({ owner, name }: Repository, board: Board) {
  const nameWithOwner = `${owner}/${name}`
  const sameRepo = (ref: IssueRef) => ref.repository.nameWithOwner === nameWithOwner

  // Auto-add usually puts every issue on the board already; add it if it isn't.
  const projectItemId = async (number: number) => {
    const response = await graphql(PROJECT_ITEMS_QUERY, { owner, repo: name, number })
    const issue = projectItemsResponseSchema.parse(response).data.repository.issue
    if (!issue) throw new Error(`Issue #${number} not found in ${nameWithOwner}`)
    const item = issue.projectItems.nodes.find((node) => node.project.id === board.projectId)
    if (item) return item.id

    const added = await graphql(ADD_ITEM_MUTATION, {
      projectId: board.projectId,
      contentId: issue.id,
    })
    return addItemResponseSchema.parse(added).data.addProjectV2ItemById.item.id
  }

  const tracker: Tracker = {
    loadSpec: async (number) => {
      const response = await graphql(SPEC_QUERY, { owner, repo: name, number })
      const issue = specResponseSchema.parse(response).data.repository.issue
      if (!issue) throw new Error(`Issue #${number} not found in ${nameWithOwner}`)

      return {
        number: issue.number,
        title: issue.title,
        body: issue.body,
        state: issue.state === "OPEN" ? "open" : "closed",
        tickets: issue.subIssues.nodes.filter(sameRepo).map((sub) => ({
          number: sub.number,
          title: sub.title,
          body: sub.body,
          state: sub.state === "OPEN" ? "open" : "closed",
          blockedBy: sub.blockedBy.nodes.filter(sameRepo).map((ref) => ref.number),
        })),
      }
    },

    closeTicket: async (number, comment) => {
      await gh("issue", "close", String(number), "-R", nameWithOwner, "--comment", comment)
    },

    comment: async (number, body) => {
      await gh("issue", "comment", String(number), "-R", nameWithOwner, "--body", body)
    },

    addLabel: async (number, label) => {
      await gh("issue", "edit", String(number), "-R", nameWithOwner, "--add-label", label)
    },

    setStatus: async (number, status) => {
      await graphql(SET_STATUS_MUTATION, {
        projectId: board.projectId,
        itemId: await projectItemId(number),
        fieldId: board.statusFieldId,
        optionId: board.statusOptions[status],
      })
    },

    assign: async (number) => {
      await gh("issue", "edit", String(number), "-R", nameWithOwner, "--add-assignee", "@me")
    },

    unassign: async (number) => {
      await gh("issue", "edit", String(number), "-R", nameWithOwner, "--remove-assignee", "@me")
    },

    dependents: async (number) => {
      const stdout = await gh(
        "api",
        `repos/${nameWithOwner}/issues/${number}/dependencies/blocking?per_page=100`
      )
      const repositoryUrl = `https://api.github.com/repos/${nameWithOwner}`
      return blockingResponseSchema
        .parse(JSON.parse(stdout))
        .filter((issue) => issue.repository_url === repositoryUrl)
        .map((issue) => ({
          number: issue.number,
          open: issue.state === "open",
          openBlockers: issue.issue_dependencies_summary.blocked_by,
        }))
    },
  }

  return {
    ...tracker,

    // Back to Todo and unassigned, for signal handlers where an async call would
    // race process.exit. The ticket is on the board already, since the run moved it.
    releaseSync: (number: number) => {
      const response = graphqlSync(PROJECT_ITEMS_QUERY, { owner, repo: name, number })
      const item = projectItemsResponseSchema
        .parse(response)
        .data.repository.issue?.projectItems.nodes.find(
          (node) => node.project.id === board.projectId
        )
      if (item) {
        graphqlSync(SET_STATUS_MUTATION, {
          projectId: board.projectId,
          itemId: item.id,
          fieldId: board.statusFieldId,
          optionId: board.statusOptions.todo,
        })
      }
      execFileSync(
        "gh",
        ["issue", "edit", String(number), "-R", nameWithOwner, "--remove-assignee", "@me"],
        GH_OPTIONS
      )
    },
  }
}
