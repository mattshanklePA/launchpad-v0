import { describe, it, expect } from "vitest"
import { applyIdeaWording, ideaWordingForTenant, ES2_IDEA_WORDING_LINE } from "@/lib/clusterPrompt"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"

describe("FIX-28: Plumb's overlap read says idea on ES2 only", () => {
  it("ES2 gets the instruction and the rewrite", () => {
    expect(ideaWordingForTenant(es2)).toContain(ES2_IDEA_WORDING_LINE)
    expect(applyIdeaWording("Consolidate under the shared BTS risk scoring use case. These use cases overlap.", es2)).toBe(
      "Consolidate under the shared BTS risk scoring idea. These ideas overlap.",
    )
  })
  it("uspto, doc and dow are unchanged", () => {
    for (const t of [uspto, doc, dow]) {
      expect(ideaWordingForTenant(t)).toBe("")
      expect(applyIdeaWording("the shared use case", t)).toBe("the shared use case")
    }
  })
})
