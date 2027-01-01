# Gestures replace whole shapes, fields send target boxes

## Context

Resize, its preview and the numeric geometry fields treated the geometry of a shape as a _Rect_: they computed a box per shape and spread `x`, `y`, `width` and `height` onto the stored shape. That is right for a rect only. A shape that stores points would have gained four foreign fields and kept its points, and neither the type checker nor a test would have noticed (spec #346).

The two callers also need different things. A gesture runs on a _Frozen_ document and previews through a draft. A geometry field writes the document through a _Live Edit_, where every command is applied to the base icon.

## Decision

One function per shape type writes box geometry, `fitShapeToBox`. Two kinds of caller use it:

- **A gesture replaces whole shapes.** It computes the finished shapes itself and carries them as _Geometry Overrides_, `Record<id, Shape>`. The canvas renders an override in place of the stored shape, and the release commits exactly those shapes through `replaceShapes`. Nothing is merged, so no shape type needs code in the registry, the renderer or the command.
- **A geometry field sends a target box.** `setBboxCommand` takes a _Bbox_ per shape and fits the stored shape into it. In a Live Edit the stored shape is the base, so stepping W down to 0 and back up restores the shape.

Further rules:

- **Replacing the whole shape depends on _Frozen_.** An override would silently undo any change made to the stored shape after `drag-start`. No command runs during a freezing gesture, so there is no such change. A gesture that doesn't freeze must not carry Geometry Overrides.
- **`resize` is the one case of the _Active Gesture_ that carries Geometry Overrides.** A later gesture that edits shapes without resizing them, such as dragging one point, uses this case too and commits through its own command with its own label over `replaceShapes`. The spec that adds the second such gesture decides whether to rename the case.
- **`flip` ships without a shape that reads it.** `fitShapeToBox` takes the mirrored axes and resize passes them, but a mirrored rect is the same rect. Without the parameter a later point-based shape would resize across its anchor without mirroring, and no check would fail.

## Considered options

- **Gestures send target boxes too.** Rejected: a box cannot describe an edit that is no resize, such as moving one point, so each of those would need its own draft format and its own branch in the renderer.
- **Fields send finished shapes too.** Rejected: a field reads the current shape, not the base. Once a shape that scales its points has collapsed to width 0, no finished shape computed from it restores the original.

## Consequences

- A new shape type gets resize and the geometry fields from its `fitShapeToBox` branch.
- `replaceShapes` doesn't compare shape types, so a later action may replace a rect with a path.
- `src/features/canvas/shapePipeline.test.ts` runs every shape type through a resize by each handle and parses the result with its strict schema.
