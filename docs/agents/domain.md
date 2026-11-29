# Domain docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Where things live

The skills are written for a `GLOSSARY.md` at the repo root. This repo keeps its glossary elsewhere:

| A skill says                | In this repo                                                   |
| --------------------------- | -------------------------------------------------------------- |
| `GLOSSARY.md`               | `docs/glossary.md`                                             |
| `GLOSSARY-MAP.md`           | doesn't exist, the repo has a single context                   |
| `docs/adr/`                 | `docs/adr/`, created with the first ADR                        |
| the repo's coding standards | `CLAUDE.md`, the thematic docs in `docs/` and `.claude/rules/` |

Never create a `GLOSSARY.md` at the root. Read and edit `docs/glossary.md` wherever a skill names `GLOSSARY.md`.

## Before exploring, read these

- **`docs/glossary.md`**: definition and boundary of every domain term.
- **The thematic doc for the area**, as listed under Required Reading in `CLAUDE.md` (`docs/state.md`, `docs/commands.md`, `docs/gestures.md` and so on). Mechanics live there, not in the glossary.
- **`docs/adr/`**, if it exists: read the ADRs that touch the area you're about to work in.

If `docs/adr/` doesn't exist, proceed silently. The `/domain-modeling` skill creates it when a decision gets recorded.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `docs/glossary.md`. Don't drift to synonyms the glossary explicitly avoids, such as "Document" for Icon.

If the concept you need isn't in the glossary yet, either you're inventing language the project doesn't use, or there's a real gap to note for `/domain-modeling`.

## Flag ADR conflicts

If your output contradicts an existing ADR or a thematic doc, say so explicitly instead of silently overriding it.
