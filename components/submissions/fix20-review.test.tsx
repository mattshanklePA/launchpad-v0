// FIX-20: no approval without the risk review, "Risk level" shows the level, and the decision box lines up.

import { describe, it, expect, vi } from "vitest"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { DecisionBlock, KeyFacts } from "./record-cockpit"
import { buildDecidedFacts, buildRiskFacts } from "./record-facts"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { tenantCopy } from "@/lib/tenant/copy"
import { render } from "@/components/cockpit/test-utils"
import { initialFormData } from "@/lib/steps"
import { buildReviewSteps, missingBeforeApproval } from "@/lib/reviewSteps"
import { computeRmfProfile } from "@/lib/nistRmf"
import type { TenantConfig } from "@/lib/tenant"
import type { Submission } from "@/lib/submissions"

vi.mock("@/lib/tenant", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/tenant")>()
  const { es2: tenant } = await import("@/lib/tenant/es2")
  return { ...real, getTenant: () => tenant }
})
vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))

const submission = { id: "es2-atr-thing", submittedAt: "2026-08-18T00:00:00.000Z", status: "in_review", formData: { ...initialFormData, useCaseTitle: "Training Readiness Gap Prediction By Unit" } } as unknown as Submission

const settled = (hi: boolean, rmf: boolean, gov: boolean) =>
  buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: hi, rmfEnabled: true, rmfSettled: rmf, governanceSettled: gov, dispositionSettled: false })

function props(tenant: TenantConfig, hi: boolean, rmf: boolean, gov: boolean): ReviewProcessProps {
  const profile = computeRmfProfile({ ...initialFormData, stageOfDevelopment: "pilot" } as never, tenant)
  return {
    submission, tenant, status: "in_review", reviewerName: "Avery", busy: false, setBusy: () => {}, assistantName: "Plumb",
    steps: settled(hi, rmf, gov), currentStepKey: "disposition", onNavigateStep: () => {},
    clusterAllMembers: [], onClusterDecided: () => {}, fd: initialFormData,
    highImpactRec: { recommendation: "no", reasons: [] },
    onSetHighImpact: () => {},
    resolvedRmf: { profile, effectiveOverall: "attention", isProposal: true },
    rmfOverriding: false, setRmfOverriding: () => {}, rmfOverrideNote: "", setRmfOverrideNote: () => {}, onConfirmRmf: () => {}, onOverrideRmf: () => {},
    governanceApplicableCount: 3, draftedByPlumb: 2, confirmedByReviewer: 0, byName: "", byEmail: "", onGovernanceSaved: async () => {},
    onApprove: () => {}, onRequestInfo: () => {}, onReject: () => {}, comment: "", onCommentChange: () => {}, onSend: () => {},
    sendDisabled: true, onDraftWithPlumb: () => {}, draftDisabled: true,
    onSaveHighImpactAnswer: async () => true, onSaveRmfAnswer: async () => true,
  }
}
const btn = (el: Element, text: string) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement

describe("FIX-20 #2: no approval without the risk review", () => {
  it("names the first of the three steps that is not answered", () => {
    expect(missingBeforeApproval(settled(true, true, true))).toBeNull()
    expect(missingBeforeApproval(settled(false, true, true))).toBe("high_impact")
    expect(missingBeforeApproval(settled(true, false, false))).toBe("rmf")
    expect(missingBeforeApproval(settled(true, true, false))).toBe("governance")
  })

  it("ES2: Approve is disabled and the line names the missing step; Reject and Request info stay available", () => {
    const el = render(<ReviewProcess {...props(es2, true, false, true)} />)
    expect(btn(el, "Approve").disabled).toBe(true)
    expect(btn(el, "Reject").disabled).toBe(false)
    expect(btn(el, "Request info").disabled).toBe(false)
    expect(el.textContent).toContain("Answer the risk framework step first.")
  })

  it("ES2: with all three answered, Approve is enabled and no line shows", () => {
    const el = render(<ReviewProcess {...props(es2, true, true, true)} />)
    expect(btn(el, "Approve").disabled).toBe(false)
    expect(btn(el, "Reject").disabled).toBe(false)
    expect(el.textContent).not.toContain("step first.")
  })

  it("uspto, doc and dow: nothing changes (Approve stays enabled with the steps unanswered)", () => {
    for (const t of [uspto, doc, dow]) {
      const el = render(<ReviewProcess {...props(t, false, false, false)} onSaveHighImpactAnswer={undefined} onSaveRmfAnswer={undefined} />)
      expect(btn(el, "Approve").disabled).toBe(false)
      expect(el.textContent).not.toContain("step first.")
    }
  })
})

const mediumIdea = { ...submission, formData: { ...submission.formData, riskPlainReason: "Touches personnel records." } } as unknown as Submission
const profile = computeRmfProfile({ ...initialFormData } as never, es2)

describe("FIX-20 #3: Risk level shows the level", () => {
  it("ES2: 'Risk level' is the idea's level and reason, and 'Risk review' is the framework's status", () => {
    const rmf = { profile: { ...profile, rationale: "Some risk steps are not covered yet" }, effectiveOverall: "attention", isProposal: true } as never
    const facts = buildRiskFacts(mediumIdea, es2, rmf, { level: "medium", word: "Medium", reason: "Touches personnel records." })
    const level = facts.find((f) => f.label === "Risk level")!
    expect(level.value).toBe("Medium")
    expect(level.reason).toBe("Touches personnel records.")
    const review = facts.find((f) => f.label === "Risk review")!
    expect(review.value).toBe("Needs attention")
    expect(review.reason).toBe("Some risk steps are not covered yet")
    const el = render(<KeyFacts facts={facts} />)
    expect(Array.from(el.querySelectorAll("dt")).map((d) => d.textContent)).toEqual(["Risk level", "Risk review"])
  })

  it("says 'Not assessed yet' when the idea has no level", () => {
    const f = buildRiskFacts(mediumIdea, es2, null, { level: "unknown", word: "Not assessed", reason: "" })
    expect(f.find((x) => x.label === "Risk level")!.value).toBe("Not assessed yet")
  })

  it("other sites keep one 'Risk level' fact showing the framework's status", () => {
    const rmf = { profile, effectiveOverall: "attention", isProposal: true } as never
    const f = buildRiskFacts(mediumIdea, doc, rmf, { level: "medium", word: "Medium", reason: "x" })
    expect(f.map((x) => x.label)).toEqual(["Risk level"])
    expect(f[0].value).toBe("Needs attention")
  })
})

describe("FIX-20 #4: the decision box lines up", () => {
  const c = tenantCopy(es2)
  const base = {
    copy: c, decision: "approved" as const, decidedByName: "Avery Lang", decidedByUnitShort: "AT&R",
    risk: { label: c.decisionFactRisk, value: "Medium", reason: "Because.", tone: "attention" as const },
    decidedAtText: "Dec 1, 2026", daysText: "3 days", locked: true, reversibilityText: "Final.",
  }
  it("row 1 is Decision, Decided by, Date; Risk is full width; Decided in and Lock close", () => {
    const facts = buildDecidedFacts(base)
    expect(facts.map((f) => f.label)).toEqual(["Decision", "Decided by", "Date", "Risk", "Decided in", "Record", "Record"])
    // MOCK-3: the decision tag leads the panel and the Locked tag closes it; the rest is the grid.
    expect(facts[0].role).toBe("decision")
    expect(facts[facts.length - 1].role).toBe("lock")
    const el = render(<DecisionBlock title="The decision" decision="approved" facts={facts} />)
    // FIX-41: the risk level moved into the verdict panel; the grid is two by two.
    expect(facts.find((f) => f.label === "Risk")?.role).toBe("risk")
    const cells = Array.from(el.querySelectorAll("dl > div"))
    expect(cells.map((c) => c.querySelector("dt")!.textContent)).toEqual(["Decided by", "Date", "Decided in", "Record"])
    expect(cells[0].className).not.toContain("col-span")
  })
})
