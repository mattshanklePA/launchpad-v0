import { describe, it, expect } from "vitest"
import { adviseNextStep, PILOT_FIRST_SENTENCE } from "@/lib/nextStepAdvice"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { es2 } from "@/lib/tenant/es2"
import { getStatus } from "@/lib/reviewWorkflow"
import type { Submission } from "@/lib/submissions"
import type { TenantConfig, ItInventoryItem } from "@/lib/tenant/types"

// Hand-built tenant: only the two fields the advice reads.
const inventory: ItInventoryItem[] = [
  { id: "i-lic", kind: "license", name: "Sample drafting license", whatItCovers: "Drafts memos.", detail: "50 seats free",
    matchWords: ["memo", "letter", "drafting"] },
  { id: "i-ai", kind: "ai_service", name: "Sample approved assistant", whatItCovers: "Answers questions.", detail: "Approved enterprise-wide",
    matchWords: ["chat", "assistant", "question"] },
  { id: "i-contract", kind: "contract", name: "Sample marketplace order", whatItCovers: "Buys software.", detail: "Open to all offices",
    matchWords: ["subscription", "software", "renewal"] },
  { id: "i-team", kind: "team", name: "Sample automation team", whatItCovers: "Builds automation.", detail: "2 developers free",
    matchWords: ["automation", "pipeline", "routing"] },
]
const tenant = {
  ...es2,
  toolsInUse: [
    { id: "t-1", name: "Sample meeting tool", office: "bts", since: "2026-01", whatItDoes: "Records meetings.", matchWords: ["meeting", "recording", "attendee"] },
  ],
  itInventory: inventory,
} as TenantConfig

const idea = (text: string, extra: Record<string, unknown> = {}): Submission =>
  ({ id: "x", submittedAt: "2026-01-01T00:00:00Z", formData: { useCaseTitle: "Idea", useCaseDescription: text, reviewStatus: "approved", ...extra } }) as unknown as Submission

describe("adviseNextStep", () => {
  it("rule 1: a tool in use matches on two words", () => {
    const a = adviseNextStep(idea("Record each meeting and list the attendee names"), tenant, [])
    expect(a.track).toBe("use_what_we_have")
    expect(a.evidence[0]).toMatchObject({ kind: "tool", name: "Sample meeting tool" })
    expect(a.why).toContain("Sample meeting tool")
  })

  it("rule 1: a license or an approved AI service matches, and names its detail", () => {
    const lic = adviseNextStep(idea("Help staff with memo and letter writing"), tenant, [])
    expect(lic.track).toBe("use_what_we_have")
    expect(lic.evidence[0]).toEqual({ kind: "license", name: "Sample drafting license", detail: "50 seats free" })
    const ai = adviseNextStep(idea("A chat assistant for staff"), tenant, [])
    expect(ai.track).toBe("use_what_we_have")
    expect(ai.evidence[0]).toMatchObject({ kind: "ai_service", detail: "Approved enterprise-wide" })
  })

  it("rule 1 needs two words, not one", () => {
    const a = adviseNextStep(idea("Write one memo"), tenant, [])
    expect(a.track).toBe("market_research")
  })

  it("rule 1 beats the vendor rule", () => {
    const a = adviseNextStep(idea("Memo and letter help", { systemSource: "vendor" }), tenant, [])
    expect(a.track).toBe("use_what_we_have")
  })

  it("rule 2: a vendor or contract source, or a vendor name, goes to vendor demos", () => {
    expect(adviseNextStep(idea("Something new", { systemSource: "vendor" }), tenant, []).track).toBe("vendor_demos")
    expect(adviseNextStep(idea("Something new", { systemSource: "contract" }), tenant, []).track).toBe("vendor_demos")
    expect(adviseNextStep(idea("Something new", { systemSourceVendorName: "A vendor" }), tenant, []).track).toBe("vendor_demos")
    expect(adviseNextStep(idea("Something new", { systemSourceVendorName: "  " }), tenant, []).track).toBe("market_research")
  })

  it("rule 2 beats the contract rule", () => {
    const a = adviseNextStep(idea("Software subscription renewal", { systemSource: "vendor" }), tenant, [])
    expect(a.track).toBe("vendor_demos")
  })

  it("rule 3: a contract vehicle matches and is named", () => {
    const a = adviseNextStep(idea("Software subscription for a team"), tenant, [])
    expect(a.track).toBe("buy")
    expect(a.evidence[0]).toMatchObject({ kind: "contract", name: "Sample marketplace order" })
    expect(a.why).toContain("Sample marketplace order")
  })

  it("rule 3 beats the build rule", () => {
    const a = adviseNextStep(idea("Software subscription and automation pipeline", { implementationComplexity: "low" }), tenant, [])
    expect(a.track).toBe("buy")
  })

  it("rule 4: low complexity and a matching team goes to build in-house", () => {
    const a = adviseNextStep(idea("Automation for routing work", { implementationComplexity: "low" }), tenant, [])
    expect(a.track).toBe("build_in_house")
    expect(a.evidence[0]).toMatchObject({ kind: "team", name: "Sample automation team" })
  })

  it("rule 4 does not apply when complexity is not low", () => {
    const a = adviseNextStep(idea("Automation for routing work", { implementationComplexity: "medium" }), tenant, [])
    expect(a.track).toBe("market_research")
  })

  it("rule 5: no match falls to market research with no evidence", () => {
    const a = adviseNextStep(idea("Something nobody has asked for before"), tenant, [])
    expect(a).toMatchObject({ track: "market_research", evidence: [], pilotFirst: false })
    expect(a.why.length).toBeGreaterThan(0)
  })

  it("pilotFirst is true for a high-impact idea and the why ends with the pilot sentence", () => {
    const a = adviseNextStep(idea("Memo and letter help", { highImpact: true, highImpactFactors: ["rights"] }), tenant, [])
    expect(a.pilotFirst).toBe(true)
    expect(a.why.endsWith(PILOT_FIRST_SENTENCE)).toBe(true)
    expect(PILOT_FIRST_SENTENCE).toBe("Pilot it before it goes into use.")
  })

  it("pilotFirst is false, and the why does not mention a pilot, for an ordinary idea", () => {
    const a = adviseNextStep(idea("Memo and letter help"), tenant, [])
    expect(a.pilotFirst).toBe(false)
    expect(a.why).not.toContain(PILOT_FIRST_SENTENCE)
  })

  it("why is one or two sentences before the pilot sentence, and never names an AI maker", () => {
    for (const t of ["Memo and letter help", "Software subscription", "Nothing matches here"]) {
      const a = adviseNextStep(idea(t), tenant, [])
      const sentences = a.why.split(/(?<=\.)\s+/).filter(Boolean)
      expect(sentences.length).toBeLessThanOrEqual(2)
      expect(a.why).not.toMatch(/anthropic|claude|openai|gpt|gemini/i)
    }
  })

  it("does not mutate the tenant or the idea", () => {
    const i = idea("Memo and letter help")
    const before = JSON.stringify([i, tenant])
    adviseNextStep(i, tenant, [])
    expect(JSON.stringify([i, tenant])).toBe(before)
  })

  it("a tenant with no inventory and no tools gets market research", () => {
    const bare = { ...es2, toolsInUse: undefined, itInventory: undefined } as TenantConfig
    expect(adviseNextStep(idea("Memo and letter help"), bare, []).track).toBe("market_research")
  })
})

describe("adviseNextStep on the ES2 sample ideas", () => {
  const cleared = es2SeedSubmissions.filter((s) => getStatus(s) === "approved")
  const tracks = cleared.map((s) => adviseNextStep(s, es2, cleared).track)
  it("gives the cleared ideas the spread IB-2 aimed for", () => {
    expect(cleared.length).toBeGreaterThan(0)
    expect(tracks).toContain("use_what_we_have")
    expect(tracks).toContain("buy")
    expect(tracks).toContain("build_in_house")
  })
})
