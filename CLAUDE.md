**Mozaicon** — a browser-based web app for designing, editing, and exporting SVG icons. Users can draw shapes, manipulate paths, apply styles, and export optimized SVG files.

**Core value prop:** Pixel-perfect icon design with keyboard-first workflow and instant SVG export.

## Required Reading

This file is the entry point. For non-trivial changes, read the matching deep-dive. Path-scoped rules in `.claude/rules/` (via `paths:` frontmatter) auto-load each subtree's non-negotiable invariants plus a pointer to its owning doc when you work there — they are a safety net, not a substitute for reading the doc:

- **`docs/architecture.md`** — system overview: layers, rendering pipeline, persistence, performance
- **`docs/state.md`** — data model (Zod schemas), atom graph, Project-vs-UI state categories
- **`docs/commands.md`** — command pattern, undo/redo, layer reorder
- **`docs/gestures.md`** — gesture registry, drafts, translation gestures, Escape priority
- **`docs/canvas-chrome.md`** — surface hierarchy, Artboard, Pixel Grid, Canvas-is-SVG invariant
- **`docs/shapes.md`** — shape model and how to add a new shape type
- **`docs/testing.md`** — test layers, golden-file conventions, Jotai test helpers
- **`docs/ui-primitives.md`** — shadcn and beui vendoring and the `primitives/` wrapper seam
- **`docs/design-tokens.md`** — token storage in `src/index.css`, the DS ↔ shadcn ↔ Tailwind mapping, theme mechanics
- **`docs/export.md`** — export pipeline, Export Parity invariant, naming rules, Sticky Export Target
- **`docs/tools.md`** — canvas input event model, tool contract (reducers, transitions, commits), tool state and derived drafts, gesture fragments

## Tech Stack

- **Build:** Vite 8, React 19, TypeScript strict
- **UI:** Tailwind CSS v4, Radix UI via shadcn/ui, being replaced by beui and `motion` (`docs/adr/0005-beui-replaces-radix.md`)
- **State:** Jotai + Immer (`jotai-immer`)
- **Canvas/SVG:** Native SVG in JSX, hand-written geometry in `src/lib/geometry/`
- **Export:** SVGO, `file-saver`. Persistence is not wired yet (see `docs/architecture.md`)
- **Testing:** Vitest, Playwright (e2e + visual)
- **Workbench:** Storybook 10

## Commands

```bash
pnpm dev              # Start dev server (Vite, port 5173)
pnpm build            # Type-check + production build
pnpm check            # Run tsc + eslint + prettier + vitest (use this before committing)
pnpm test             # Vitest watch mode
pnpm test:e2e         # Playwright tests
pnpm lint             # ESLint with --fix
pnpm format           # Prettier write
pnpm storybook        # Start Storybook on port 6006
pnpm build-storybook  # Build static Storybook
```

**Always run `pnpm check` after making changes.** It's the single source of truth for "does this pass CI".

`pnpm install` sets up two Husky hooks. Pre-commit lints and format-checks the staged files. Pre-push refuses while there are uncommitted or untracked changes, then runs the full `pnpm check`. Don't skip them with `--no-verify`.

## Key Concepts

- **Project:** The top-level container holding many icons. One in-memory project per session (`projectAtom`).
- **Icon:** One designable SVG — name, viewBox, shapes. Formerly "Document" (term retired). The **active icon** is what the canvas edits, accessed via the `activeIconAtom` lens.
- **Shape:** A single element. Today `rect` is the only type; the union in `src/types/shapes.ts` grows per `docs/shapes.md`. Each has a stable `id`.
- **Selection:** Array of shape IDs. Multi-select is first-class.
- **Command:** Every mutation goes through a command (for undo/redo). See `src/store/commands/`.
- **Tool:** A reducer over its own state union (`src/features/toolbar/tools/`), fed by the Canvas Input Dispatcher (`src/features/canvas/input/`). Select is the default tool. See `docs/tools.md`.

## Folder Structure

```
src/
  features/         # Feature slices (canvas, toolbar, properties, layers, icons, history, shortcuts, export, storage)
  store/            # Jotai state
    atoms/          # Primitive + derived atoms (project, selection, history, hover, gestures/, …)
    commands/       # Undoable mutations via createCommand
    hooks/          # Composed hooks (reserved)
  lib/              # Pure utilities, no React (svg/, geometry/, util/, ids, utils)
  components/       # App-level components
    primitives/     # Wrapper seam over shadcn and beui — import from here
    ui/             # Vendored shadcn, and beui in ui/beui/ (don't hand-edit, don't import directly)
  types/            # Shared TS types + Zod schemas
```

**Rule of thumb:** If it's specific to a feature, put it in `features/<name>/`. If it's reused across features, promote it to `lib/` or `components/`.

## Conventions

### TypeScript

- **Strict mode is on.** No `any`, no `@ts-ignore` without a comment explaining why.
- **Schemas first:** Define Zod schemas in `src/types/`, derive TS types via `z.infer<>`.
- **Discriminated unions for shapes:** Always check `shape.type` before accessing type-specific fields.

### React

- For atoms, prefer `useAtom(xAtom)` / `useAtomValue(xAtom)` directly in components — don't wrap every atom in a custom hook.
- Don't prop-drill — read from atoms.
- Memoize only when profiled, not preemptively.

### State

- **All mutations via commands.** Don't call `set` on primitive atoms from components — dispatch via command atoms in `store/commands/` (use `createCommand`).
- **Small atoms, derived views.** Prefer many focused atoms + `atom((get) => …)` for computed state over one big atom.
- **Selection is session-local but goes through commands.** Don't embed selection in shape data, and don't `set(selectedIdsAtom, …)` directly from features — dispatch `selectShapesCommand` / `toggleSelectionCommand` / `clearSelectionCommand`. Selection is an undo step on the active icon's own history, except while that icon has something to redo (ADR 0002, `docs/adr/0002-undo-history-per-icon.md`). Details → `docs/state.md` (Selection Atom) + `docs/commands.md`.

Details (atomFamily, atomWithImmer) → `docs/state.md`; command internals → `docs/commands.md`.

### Files

- **Keep files under 300 lines.** Split by responsibility when they grow. ESLint fails the check above 300 (tests and e2e specs exempt).
- **One component per file.** Name file same as component (`ShapeInspector.tsx`).
- **Co-locate tests:** `Foo.tsx` + `Foo.test.tsx` in the same folder.
- **Docs follow the same budget.** Keep each `docs/*.md` under ~350 lines; when one outgrows it, split by subsystem and add the new doc to Required Reading. Don't restate a doc's content here — CLAUDE.md holds rules and pointers only.
- **Rules mirror docs.** Each `.claude/rules/*.md` holds only the non-negotiable invariants for its `paths:` scope plus a pointer to the owning doc — never doc content. When an invariant changes in a doc, update the matching rule in the same change.

### Comments

**Default: do not add comments.** Write a comment ONLY if it falls into one of these three buckets:

1. A non-obvious _why_ a reviewer would otherwise ask out loud (e.g. `// preallocate to avoid GC churn during drag`)
2. A workaround that links to an issue (e.g. `// workaround: react#12345`)
3. A `TODO`/`FIXME` with context and a follow-up

If a comment restates what the code already says, delete it. Names, types, and small functions carry the meaning. Never leave commented-out code — git has history.

### Tool Hygiene

Patterns that recurred in past sessions and cost real turns. Apply them by default — only deviate with a reason.

- **Edit, don't rewrite.** Use `Edit` for any change that touches less than ~70% of a file. `Write` is for new files or full rewrites — using it to "edit" risks silently deleting unrelated content.
- **Read, don't `cat | head | tail`.** Use the `Read` tool with `offset`/`limit` to inspect parts of a file. Long shell pipelines on the same file across turns are wasted round-trips.
- **Git archaeology in one shot.** To find when a symbol, atom, or behaviour changed, use `git log -S '<symbol>' --oneline -- <path>` or `git log -p -- <path>` once. Don't stash/checkout-loop through commits to bisect by hand.
- **Baseline before chasing reds.** When tests are red on the working branch, first run `pnpm check` (or the failing subset) on `main` to capture pre-existing failures. Don't fix Storybook a11y or unrelated e2e reds that were broken before your change.
- **Parallel reads.** Independent `Read`/`Grep`/`Bash` calls go in one message. Sequential is only for genuinely dependent calls (e.g. needing a file path from `Grep` output).
- **Scoped checks in the loop, full `pnpm check` only before committing.** During iteration run `pnpm check:scoped <files you edited>` — it runs Prettier + ESLint (cached) + `vitest related` on just those files (~5s vs ~55s) and skips `tsc` because the LSP `<new-diagnostics>` push already surfaces new type errors after every edit. You know your exact changed-set, so pass the files explicitly. Run the **full** `pnpm check` once before committing — it stays the quality gate (whole-program `tsc` + full suite catch anything the import-graph-scoped run misses). Don't run the full check after every single `Edit`.
- **LSP for types and references.** `hover` gives the real inferred type, `findReferences` is scope-aware (vs. Grep matching strings). Cold-start quirks: batch a cheap `documentSymbol` in the same message as your first real LSP call (`tsserver` indexes lazily), and group multiple LSP questions about the same file into one message. Retry once when `hover` returns `any` on a clearly-typed symbol, `findReferences` returns ≤ 2 results for an _exported_ symbol, or `goToDefinition` lands on the call site.
- **LSP diagnostics arrive as a push, not a tool call.** The `typescript-lsp` plugin (enabled via `ENABLE_LSP_TOOL=1`) emits a `<new-diagnostics>` system reminder after every `Edit`/`Write` that introduces a _new_ TS error. Trust those for fast feedback — they only fire on changes, so pre-existing reds need `pnpm check`.

## Testing Strategy

Test at the layer where the logic lives, smallest first: pure logic → component → e2e. Layer table, golden-file conventions, and Jotai test helpers → `docs/testing.md`.

- **Don't remove, skip or weaken a test unless the task calls for it.** No `.skip`, `.todo` or narrowed `include`/`exclude`, and no assertion loosened until it passes. A red test points at the code.

## Common Tasks

Before starting, open the matching doc — it has the full walkthrough.

| Task                    | Read first              | Entry point                                                                    |
| ----------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| Add a shape type        | `docs/shapes.md`        | `src/types/shapes.ts`                                                          |
| Add a command           | `docs/commands.md`      | `src/store/commands/` via `createCommand`                                      |
| Add a gesture           | `docs/gestures.md`      | `src/store/atoms/gestures/registry.ts`                                         |
| Add a tool              | `docs/tools.md`         | `src/features/toolbar/registry.tsx` (`TOOL_REGISTRY`)                          |
| Add a shadcn primitive  | `docs/ui-primitives.md` | `pnpm dlx shadcn@latest add <name>`, then wrap in `src/components/primitives/` |
| Vendor a beui component | `docs/ui-primitives.md` | copy into `src/components/ui/beui/` by hand, never with `shadcn add`           |
| Add an export format    | `docs/export.md`        | `src/features/export/`                                                         |
| Add a keyboard shortcut | —                       | `src/features/shortcuts/registry.ts` (one-shot only, see below)                |
| Write tests             | `docs/testing.md`       | Co-located `*.test.ts` next to source                                          |

### Debugging canvas issues

- The `<svg>` DOM reflects atom state 1:1 — inspect in devtools first.
- `jotai-devtools` (`<DevTools />` in dev mode) shows all atom values.
- Unnecessary re-renders → atom is too coarse-grained, split it.
- `pnpm test:e2e --headed` watches Playwright drive the canvas.

## What NOT to Do

- ❌ Don't manipulate the SVG DOM imperatively (no `ref.current.setAttribute`). React renders it.
- ❌ Don't add a new state management library. Jotai handles everything here.
- ❌ Wrong atom granularity in either direction: no monolithic app-state atom, and no subscribing to a large atom to read one field — use small atoms + derived atoms.
- ❌ Don't use `dangerouslySetInnerHTML`. For user SVG content, parse it via DOMParser and validate. ESLint rejects the attribute.
- ❌ Don't bypass the command pattern for "small" changes. Undo/redo depends on it.
- ❌ Don't import from `@/components/ui/*` outside `src/components/primitives/**`. App code goes through the primitives seam; see `docs/ui-primitives.md`. ESLint will flag it.
- ❌ Don't add a global `keydown`/`keyup` listener. The one Keyboard Router in `src/features/shortcuts/useGlobalShortcuts.ts` is the only one (I9, enforced by ESLint). The key-listener allowlist in `eslint.config.js` holds its file and the vendored `src/components/ui/beui/`. A one-shot shortcut goes in a binding table (`src/features/shortcuts/registry.ts`); a held-key Gesture (like Nudge) is a tool fragment that takes its keys through `capturesKey`. See `docs/tools.md` § Keyboard Router.
- ❌ Don't add comments that restate the code. Default is no comment; only the three buckets in `Conventions > Comments` are allowed.
- ❌ Don't commit without running `pnpm check`.

## MCP Servers Configured

Project-level, in `.mcp.json`:

- **beui** (`https://mcp.beui.dev/mcp`, no login) — find beui components and read their usage and source. Don't follow its install commands; see `docs/ui-primitives.md`.

Available via user-level config:

- **Context7** (`claude.ai Context7` + `plugin:context7:context7`) — fetch up-to-date library/framework docs. Prefer this over web search for API/CLI/SDK questions.

## Agent skills

Skills are vendored from `mattpocock/skills` into `.agents/skills/` and symlinked from `.claude/skills/`. `skills-lock.json` pins their hashes, so don't hand-edit them. Repo-specific answers go into the three docs below.

- **Issue tracker:** GitHub Issues of `ms007/mozaicon` via `gh`, mirrored on GitHub Project `ms007/projects/1`. See `docs/agents/issue-tracker.md`.
- **Triage labels:** the five canonical labels, unchanged (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.
- **Domain docs:** the glossary is `docs/glossary.md`, not a root `GLOSSARY.md`. See `docs/agents/domain.md`.
- **Sandcastle:** `pnpm sandcastle <issue-number>` implements the sub-issues of a spec unattended and lands them on a local `spec/<number>` branch. See `.sandcastle/README.md`.

## When You're Stuck

- Search existing tests for usage patterns (`grep -r` in `src/`). `src/features/canvas/` is the most mature reference when conventions are unclear.
- About to suppress a TypeScript error? Stop — it's almost always pointing to a real missing case.

## Definition of Done

A change is done when:

- [ ] `pnpm check` passes (covers tsc + eslint + prettier + vitest)
- [ ] New logic has tests at the appropriate layer
