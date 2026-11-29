# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## GitHub Project

Every issue a skill creates or works on also lives on the GitHub Project **Mozaicon**: https://github.com/users/ms007/projects/1. The project is the board the human reads; the issues stay the source of truth. Dependencies themselves are GitHub's native issue dependencies (see "Blocking" above).

Fixed ids (re-read with `gh project field-list 1 --owner ms007 --format json` if a command reports an unknown id):

| Thing                     | Id                               |
| ------------------------- | -------------------------------- |
| Project number            | `1` (owner `ms007`)              |
| Project node id           | `PVT_kwHOABuQO84BVaaS`           |
| `Status` field id         | `PVTSSF_lAHOABuQO84BVaaSzhQ2Ys0` |
| `Status` = Todo           | `7b80f62c`                       |
| `Status` = In Progress    | `6d712bff`                       |
| `Status` = In Review      | `1ca5b023`                       |
| `Status` = Ready to Merge | `51b8a745`                       |
| `Status` = Done           | `dd0ef0b5`                       |

The board has no `Blocked` option. A ticket with open blockers sits on `Todo`, so the `Todo` column is not the frontier. `In Review` and `Ready to Merge` come from an older workflow. No skill and no Sandcastle run sets them.

### Operations

- **Add an issue to the project** (right after `gh issue create`): `gh project item-add 1 --owner ms007 --url <issue-url> --format json --jq .id`. The returned id is the **project item id** (`PVTI_…`), needed for every status change. Look it up later with `gh project item-list 1 --owner ms007 --limit 500 --format json --jq '.items[] | select(.content.number == <n>) | .id'`. The board holds more items than `item-list` returns by default, so keep the `--limit`.
- **Set status**: `gh project item-edit --project-id PVT_kwHOABuQO84BVaaS --id <item-id> --field-id PVTSSF_lAHOABuQO84BVaaSzhQ2Ys0 --single-select-option-id <option-id>`.
- **Read the board**: `gh project item-list 1 --owner ms007 --limit 500 --format json --jq '.items[] | {number: .content.number, title, status, assignees}'`.

Of the project's built-in automations only the two auto-add workflows are on (open issues and sub-issues from `ms007/mozaicon`). "Item added → Todo" and "Item closed → Done" are off, so nothing sets `Status` unless a skill or the Sandcastle run does. Set it explicitly at every transition below. Auto-add often wins the race, and `item-add` then fails with `Content already exists in this project`. Treat that error as success and look up the item id with the `item-list` query from **Add an issue to the project**; keep the call, since auto-add does not always fire first.

### Status transitions

| Event                                                     | `Status`      |
| --------------------------------------------------------- | ------------- |
| Issue created, with or without open blockers              | `Todo`        |
| Ticket claimed (`--add-assignee @me`)                     | `In Progress` |
| Issue closed (resolved or ruled out of scope / `wontfix`) | `Done`        |

Wire blocking edges right after creating the ticket. They decide what is workable, the board doesn't.

### Hierarchy

When tickets are cut from a parent issue (`/to-tickets`) or a wayfinder map, link them as GitHub **sub-issues** of that parent (`gh api --method POST repos/ms007/mozaicon/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`, database id as for blocking). The project renders the `Parent issue` and `Sub-issues progress` fields from that link, so grouping the board by parent needs no extra bookkeeping.

### Frontier

The frontier query is issue-based (see "Wayfinding operations"): open, `blocked_by == 0`, no assignee. The board can't show it without a `Blocked` option. If board and issue disagree, the issue wins and the board gets corrected.

## Sandcastle

`pnpm sandcastle <issue-number>` works through the sub-issues of a spec issue unattended, in the order their native blocking edges give, and lands them on a local branch `spec/<number>`. It reads only sub-issue links, blocking edges and open/closed state. Labels don't route anything: the old `sandcastle` and `hitl` labels are history. A ticket that needs a human must not be a sub-issue of a spec you hand to the run, or must be closed first. A ticket the run gives up on gets the `ready-for-human` label. See `.sandcastle/README.md`.
