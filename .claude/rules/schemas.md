---
paths:
  - 'src/types/**'
---

# Types & Schemas

Read @docs/state.md (data model) and @docs/shapes.md (shape contract) before
changing schemas.

## Non-negotiables

- **Schemas first.** Every runtime data shape gets a Zod schema in
  `src/types/`; derive TS types via `z.infer<>`. No hand-written parallel
  types. The one exception is the `ViewBox` tuple type in
  `src/types/shapes.ts`, which types `DEFAULT_VIEWBOX` for the schema's
  own default.
- **`Shape` is a discriminated union on `type`.** Dispatch on it with
  ts-pattern's `match(shape)...exhaustive()`, never `switch` or a
  catch-all. Adding a member makes every such `match` a compile error.
  Walk through each one following the walkthrough in @docs/shapes.md.
  Never cast away an exhaustiveness error.
- **No type-specific fields on `ShapeBase`.** If only one shape needs it,
  it lives on that shape.
