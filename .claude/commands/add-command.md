---
description: Add a new undoable command to the store
argument-hint: <commandName>
allowed-tools: Read, Edit, Write, Glob, Grep, Bash(pnpm check)
---

# Add Command: $ARGUMENTS

Add a new undoable command called `$ARGUMENTS` to the store.

## Before starting

Read:

1. @docs/commands.md — the command pattern (required)
2. @src/store/commands/createCommand.ts — the `createCommand` helper
3. @src/store/commands/moveSelection.ts — a reference implementation
4. @src/store/commands/moveSelection.test.ts — the testing pattern

## Task

1. Create the command in `src/store/commands/$ARGUMENTS.ts`
2. Use the `createCommand` helper — do NOT write a raw write-only atom
3. Keep the apply function pure: `(icon, payload, selection) => CommandResult`. No side effects.
4. Return a new icon through spread copies, and `{}` (or the same reference) when nothing changes, so the no-op guard in `createCommand` sees it
5. Write tests in the same folder covering:
   - Happy path (state changes as expected)
   - No-op case (e.g., unknown id, empty payload)
   - One undo step (`countUndoSteps`, `peekUndo` from `src/test/history.ts`, never the raw stacks)
   - Round-trip through undo/redo

## Rules

- **Never call `set(activeIconAtom, ...)` from a component.** Commands are the only path.
- **Don't add side effects inside `apply`.** If you need them, use a separate effect atom.
- **Cumulative payloads if a numeric field dispatches it.** Inside a Live Edit (Step Run) every call is computed from the state at the start, so the payload must be absolute (`width: 27`), never an increment (`+1`). See @docs/commands.md § Live Edit.
- **The label string is recorded on the History Entry** (read by tests and Live Edit merging today, no UI shows it yet). Make it a clean verb phrase like "Move shape" or "Change fill".
- Run `pnpm check` before reporting done.

## Report back

- The command's file path and label
- What payload shape it takes
- Test coverage summary
- Any atoms you had to add or modify
