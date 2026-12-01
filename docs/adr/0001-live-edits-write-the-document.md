# Live Edits write the document

## Context

Every interactive change in Mozaicon followed _draft-then-commit_: a transient draft atom carries the preview, and one command writes the document when the interaction ends. For the numeric property fields this gave two sources of truth — the draft the canvas showed and the document that export, the fields and every other reader saw — and two code paths that compute the same result. Three differences between preview and commit were known: the geometry preview was not quantized, the selection bbox during a step counted hidden shapes, and the field kept counting past a clamp only the command knew (a corner radius above half the shorter side) while the canvas stopped. The export shortcut, which works inside a focused field, exported the old value while the canvas showed the stepped one.

## Decision

Numeric property fields use a **Live Edit** instead of a draft. While a Live Edit is open, every command bound to it writes the document. Each command is computed from the project and selection as they stood when the Live Edit began (the base), and its payload is cumulative relative to that start, so stepping back past a clamp restores the original exactly. The _History Entry_ is written once, when the Live Edit closes: commit pushes base → current (nothing if the project is the base by reference), revert restores the base and leaves the history alone. Foreign commands, project commands and undo/redo commit an open Live Edit before they run.

Mechanics → [`commands.md`](../commands.md) § Live Edit.

## Considered options

- **History bracket** — keep one entry open, merge entries into it, apply each step incrementally to the current document. Rejected: incremental steps lose information at clamps and drift (stepping back after a clamp does not return to the original; see #262).
- **Generic pending-command overlay** — render the document with a not-yet-committed command applied on top. Rejected: it keeps two document layers, which is the problem being solved.
- **Merge-on-push** (Qt `QUndoCommand::mergeWith`) or **time-grouped history** — Rejected: no explicit end, so no clean revert and no defined point at which an entry is final.
- **History marks** (tldraw `mark` / `bailToMark`) — Rejected: built for runs that mix several commands; a Step Run is always one command, and a single bound label is simpler.

## Consequences

- The document is the only place a stepped value lives; canvas, fields, sliders and export agree at every moment.
- Commands taking part in a Live Edit must accept cumulative (absolute) payloads. Increment payloads cannot take part; this is pinned by a test.
- Commands inside a Live Edit see the base selection and do not change the selection.
- Pointer gestures (Move, Resize, Draw, Marquee) and the _Color Picker_ keep their drafts, because nothing has failed there yet. Nudge already holds a cumulative delta and is the next candidate.
- Writing the document per step must not multiply saves; persistence, when wired, is planned with a one-second debounce.
