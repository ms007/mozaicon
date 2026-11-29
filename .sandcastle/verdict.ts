import { z } from "zod"

// The reviewer prompt asks for exactly this shape inside <verdict>…</verdict>.
const verdictSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approved"), notes: z.array(z.string()) }),
  z.object({
    decision: z.literal("rework"),
    findings: z.array(z.string()).min(1),
    notes: z.array(z.string()),
  }),
])

const VERDICT_BLOCK = /<verdict>([\s\S]*?)<\/verdict>/g

// Takes the last block, so an echoed prompt or an earlier draft never wins over
// the reviewer's final answer. Tolerates a ```json fence inside the tag.
export function parseVerdict(output: string) {
  const blocks = [...output.matchAll(VERDICT_BLOCK)]
  const last = blocks.at(-1)?.[1]
  if (last === undefined)
    return { kind: "invalid", reason: "no <verdict> block in the output" } as const

  const json = last
    .trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "")
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { kind: "invalid", reason: "the <verdict> block is not JSON" } as const
  }

  const parsed = verdictSchema.safeParse(raw)
  if (!parsed.success) {
    return {
      kind: "invalid",
      reason: `the verdict has the wrong shape: ${z.prettifyError(parsed.error)}`,
    } as const
  }
  return { kind: "valid", verdict: parsed.data } as const
}
