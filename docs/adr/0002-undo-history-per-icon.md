# Undo history per icon

## Context

PRD #119 put selection on one project-wide history: every effective selection change is a _History Entry_, and switching the _Active Icon_ is one combined entry (modelled on a Figma page switch). In practice a single click after an undo cleared the redo stack, and five clicks meant six undos before the actual edit came back. Figma's behaviour was then tested directly (figma.com in the browser, 2026-12-04) instead of being assumed:

- Selection changes are their own undo steps, but while the redo stack is non-empty a selection change is not recorded and leaves redo intact. A click on empty canvas behaves the same way.
- Pressing on an unselected shape and dragging it is one step: one undo restores the position and the previous selection.
- All pages of a file share one history. Page switches are their own steps, but only some of the time.
- Every page remembers its own selection.

## Decision

An _Icon_ corresponds to a Figma **file**, not a page. The Icons panel looks like Figma's page list, but each icon is a document of its own. From this:

- **Every icon has its own undo and redo stack.** Entries snapshot the icon, not the project. Undo and redo act only on the active icon.
- **Switching the active icon is navigation.** It pushes no entry and leaves every stack, including redo, untouched.
- **Every icon remembers its own selection** for the session. Restoring it drops ids that no longer exist. A new icon starts with an empty selection.
- **Selection follows Figma.** A selection-only change is its own entry, except while the active icon's redo stack is non-empty: then it only sets the selection. Selecting a shape by dragging it is one combined entry together with the move.
- **Adding and deleting an icon are not undoable**, as Figma files are not part of a file's history. Deleting asks for confirmation in an AlertDialog. The deleted icon's history goes with it. Renaming an icon is an entry on that icon's stack.

## Considered options

- **One shared history, as in Figma's pages** (the PRD #119 model). Rejected: an undo that jumps into another icon reads as wrong once icons are seen as files, and the page-switch steps Figma records are inconsistent.
- **Selection never recorded.** Rejected: it departs from Figma, which records selection steps and only protects redo.
- **Add/delete on the stack of the icon that is active afterwards**, so that undo can restore a deleted icon. Rejected in favour of the Figma file model. A trash for deleted icons can come later as its own feature.

## Consequences

- `HistoryEntry` and the _Live Edit_ base change from `Project` to icon snapshots. Project-level commands no longer push project snapshots.
- Deleting an icon is final once confirmed. The AlertDialog primitive (shadcn `alert-dialog`, wrapped in `primitives/` with a story) is a prerequisite.
- The glossary (_Active Icon_, _Selection_, _Selection-Command_, _History Entry_, _Drag-to-Move_), `commands.md`, `state.md`, `gestures.md`, `CLAUDE.md` and the matching `.claude/rules/` file still describe the PRD #119 model. Each is updated in the change that implements its part.
