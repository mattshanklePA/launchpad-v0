// U4-1 (#523): the word the overlap group screens use for an office. The demo
// site says "Component"; ES2, USPTO, Commerce (doc) and DoW read as they did.

import { describe, it, expect, afterEach, vi } from "vitest"
import { render } from "@/components/cockpit/test-utils"

vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }))
vi.mock("@/lib/rationalizationActions", () => ({
  applyRationalizationDecision: async () => {},
  undoRationalizationDecision: async () => {},
}))
vi.mock("@/lib/auth", () => ({ getSession: () => null }))

import { ClusterMembers } from "./cluster-members"
import { ClusterDecision } from "./cluster-decision"
import { clusterFallback } from "@/lib/clusterFallback"
import { clusterMemberSummary } from "@/lib/clusterPrompt"
import { tenantCopy } from "@/lib/tenant/copy"
import { demo } from "@/lib/tenant/demo"
import { getTenant } from "@/lib/tenant"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"

const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function member(id: string): Submission {
  return {
    id,
    submittedAt: "2026-01-01T00:00:00.000Z",
    status: "submitted",
    formData: { ...initialFormData, useCaseTitle: id, submitterName: "A B", submitterOffice: "other" } as FormData,
  }
}
const members = [member("m1"), member("m2")]
const cluster = { id: "m1", memberIds: ["m1", "m2"], maxSimilarity: 0.5 } as never

// The five places, read under the active site.
function five() {
  const card = render(<ClusterMembers members={members} currentLeadId="m1" decided={false} onSelectLead={() => {}} />)
  const cardLabel = card.querySelector("p.ks-microlabel")!.textContent
  const table = render(<ClusterMembers members={members} currentLeadId="m1" decided={false} onSelectLead={() => {}} cockpit />)
  const header = Array.from(table.querySelectorAll("th")).map((t) => t.textContent)
  const decision = render(<ClusterDecision cluster={cluster} members={members} decision={undefined} leadId="m1" onDecided={() => {}} />)
  const sentence = decision.querySelector("p.mt-0\\.5")!.textContent
  const tradeoff = clusterFallback().tradeoff
  const summary = clusterMemberSummary(members[0], 0)
  return { cardLabel, header, sentence, tradeoff, summary }
}

describe("overlap group office word", () => {
  it("demo: Component / component in all five places", () => {
    process.env.NEXT_PUBLIC_TENANT = "demo"
    const r = five()
    expect(r.cardLabel).toBe("Component")
    expect(r.header).toContain("Component")
    expect(r.sentence).toContain("leaves each component its own approval.")
    expect(r.tradeoff).toBe("Consolidating would lose each component's own approval record, which is hard to restore later.")
    expect(r.summary).toContain("\nComponent: ")
    for (const text of [r.cardLabel, ...r.header, r.sentence, r.tradeoff, r.summary]) expect(text).not.toMatch(/program office/i)
  })

  it.each(["es2", "uspto", "doc", "dow"])("%s: today's words, letter for letter", (t) => {
    process.env.NEXT_PUBLIC_TENANT = t
    const r = five()
    expect(r.cardLabel).toBe("Program office")
    expect(r.header).toContain("Program office")
    expect(r.sentence).toContain("leaves each program office its own approval.")
    expect(r.tradeoff).toBe("Consolidating would lose each program office's own approval record, which is hard to restore later.")
    expect(r.summary).toContain("\nProgram office: ")
  })

  it("each site's two keys come from its own setup", () => {
    for (const t of ["es2", "uspto", "doc", "dow", "demo"]) {
      process.env.NEXT_PUBLIC_TENANT = t
      const c = tenantCopy(getTenant())
      expect(c.overlapOfficeLabel).toBe(t === "demo" ? "Component" : "Program office")
      expect(c.overlapOfficeNoun).toBe(t === "demo" ? "component" : "program office")
    }
  })

  it("demo's two keys hold no 'Program office'", () => {
    const c = tenantCopy(demo)
    expect(c.overlapOfficeLabel).not.toMatch(/program office/i)
    expect(c.overlapOfficeNoun).not.toMatch(/program office/i)
  })

  it("demo's assistant background says 'every component', not 'every bureau'", () => {
    expect(demo.strategicContext).toContain("every component reports its AI use cases")
    expect(demo.strategicContext).not.toContain("every bureau")
  })
})
