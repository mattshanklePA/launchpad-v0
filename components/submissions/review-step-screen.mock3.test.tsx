// MOCK-3 (#440): the review step screen matches Review-Decide.dc.html (ES2). Setup copied from review-step-screen.test.tsx.

import { describe, it, expect, vi } from "vitest"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { ReviewStepList } from "./review-step-list"
import { es2 } from "@/lib/tenant/es2"
import { tenantCopy } from "@/lib/tenant/copy"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { render } from "@/components/cockpit/test-utils"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { initialFormData } from "@/lib/steps"
import { buildReviewSteps, type ReviewStep, type ReviewStepKey } from "@/lib/reviewSteps"
import { computeRmfProfile } from "@/lib/nistRmf"
import type { TenantConfig } from "@/lib/tenant"

vi.mock("@/lib/tenant", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/tenant")>()
  const { es2: tenant } = await import("@/lib/tenant/es2")
  return { ...real, getTenant: () => tenant }
})
vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))

const submission = { id: "es2-acws-thing", submittedAt: "2026-08-18T00:00:00.000Z", status: "in_review", formData: { ...initialFormData, useCaseTitle: "Supplier risk scoring", submitterName: "Andre Duval", problemDefinition: "Reports take weeks." } } as never

const steps = (hasCluster: boolean): ReviewStep[] =>
  buildReviewSteps({ hasCluster, clusterSettled: false, highImpactSettled: false, rmfEnabled: true, rmfSettled: false, governanceSettled: false, dispositionSettled: false })

function props(tenant: TenantConfig, key: ReviewStepKey, extra: Partial<ReviewProcessProps> = {}): ReviewProcessProps {
  const profile = computeRmfProfile({ ...initialFormData, stageOfDevelopment: "pilot" } as never, tenant)
  return {
    submission,
    tenant,
    status: "in_review",
    reviewerName: "Avery",
    busy: false,
    setBusy: () => {},
    assistantName: "Plumb",
    steps: steps(false),
    currentStepKey: key,
    onNavigateStep: () => {},
    clusterAllMembers: [],
    onClusterDecided: () => {},
    fd: initialFormData,
    highImpactRec: { recommendation: "yes", reasons: ["r1", "r2", "r3", "r4"] },
    onSetHighImpact: () => {},
    resolvedRmf: { profile: { ...profile, overall: "attention", flags: ["Measure: No plan for testing after launch."] }, effectiveOverall: "attention", isProposal: true },
    rmfOverriding: false,
    setRmfOverriding: () => {},
    rmfOverrideNote: "",
    setRmfOverrideNote: () => {},
    onConfirmRmf: () => {},
    onOverrideRmf: () => {},
    governanceApplicableCount: 3,
    draftedByPlumb: 2,
    confirmedByReviewer: 0,
    byName: "",
    byEmail: "",
    onGovernanceSaved: async () => {},
    onApprove: () => {},
    onRequestInfo: () => {},
    onReject: () => {},
    comment: "",
    onCommentChange: () => {},
    onSend: () => {},
    sendDisabled: true,
    onDraftWithPlumb: () => {},
    draftDisabled: true,
    onSaveHighImpactAnswer: async () => true,
    onSaveRmfAnswer: async () => true,
    ...extra,
  }
}


describe("MOCK-3 review step screen", () => {
  it("what the record says is a labelled panel; the risk step uses the risk profile's own label", () => {
    const rmf = render(<ReviewProcess {...props(es2, "rmf")} />)
    expect(rmf.querySelector('[data-review="record-says-label"]')!.textContent).toBe("What the risk profile says")
    expect(rmf.querySelector('[data-review="record-says-panel"]')).not.toBeNull()
    const hi = render(<ReviewProcess {...props(es2, "high_impact")} />)
    expect(hi.querySelector('[data-review="record-says-label"]')!.textContent).toBe("What the record says")
  })

  it("needs attention is a boxed line with a bold lead and an amber diamond", () => {
    const el = render(<ReviewProcess {...props(es2, "rmf")} />)
    const box = el.querySelector('[data-review="needs-attention"]')!
    expect(box.querySelector("strong")!.textContent).toBe("Needs attention:")
    expect(box.querySelector("svg path")).not.toBeNull()
    expect(box.textContent).toBe("Needs attention: No plan for testing after launch.")
  })

  it("Plumb's advice has a blue top rule, a filled tag, and the suggestion as a heading", () => {
    const el = render(<ReviewProcess {...props(es2, "high_impact")} />)
    const box = el.querySelector('[data-review="plumb-advice"]')!
    expect(box.className).toContain("border-t-[3px]")
    expect(box.className).not.toContain("border-l-")
    expect(box.querySelector('[data-cockpit="square-tag"]')!.className).toContain("bg-[var(--ks-active-blue-dark)]")
    expect(box.querySelector('[data-review="advice-heading"]')!.textContent).toBe("Suggests: Not high-impact")
  })

  it("the answer panel's title and reason label follow the mock", () => {
    const el = render(<ReviewProcess {...props(es2, "high_impact")} />)
    expect(el.querySelector("legend")!.className).toContain("font-heading")
    expect(el.querySelector("label[for='high_impact-reason']")!.className).toContain("uppercase")
  })

  it("doc, dow and uspto keep the guided process: no labelled record panel", () => {
    for (const t of [doc, dow, uspto]) {
      const el = render(<ReviewProcess {...{ ...props(t, "rmf"), onSaveHighImpactAnswer: undefined, onSaveRmfAnswer: undefined }} />)
      expect(el.querySelector('[data-review="record-says-panel"]')).toBeNull()
      expect(el.querySelector('[data-review="plumb-advice"]')).toBeNull()
    }
  })
})
