// FIX-23 #3: a reviewer does not decide their own idea (ES2). Approve and Reject are off, the line says why,
// Request info stays open, and other sites are unchanged.

import { describe, it, expect, vi } from "vitest"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { render } from "@/components/cockpit/test-utils"
import { initialFormData } from "@/lib/steps"
import { buildReviewSteps } from "@/lib/reviewSteps"
import { computeRmfProfile } from "@/lib/nistRmf"
import type { TenantConfig } from "@/lib/tenant"
import type { Submission } from "@/lib/submissions"

vi.mock("@/lib/tenant", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/tenant")>()
  const { es2: tenant } = await import("@/lib/tenant/es2")
  return { ...real, getTenant: () => tenant }
})
vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))

const LINE = "You sent this idea, so another reviewer in your office decides it."
const submission = { id: "es2-atr-thing", submittedAt: "2026-08-18T00:00:00.000Z", status: "in_review", formData: { ...initialFormData, useCaseTitle: "Guidance Change Briefs" } } as unknown as Submission
const steps = buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: true, rmfEnabled: true, rmfSettled: true, governanceSettled: true, dispositionSettled: false })

function props(tenant: TenantConfig, ownIdea: boolean): ReviewProcessProps {
  const profile = computeRmfProfile({ ...initialFormData, stageOfDevelopment: "pilot" } as never, tenant)
  return {
    submission, tenant, status: "in_review", reviewerName: "Alan", busy: false, setBusy: () => {}, assistantName: "Plumb",
    steps, currentStepKey: "disposition", onNavigateStep: () => {},
    clusterAllMembers: [], onClusterDecided: () => {}, fd: initialFormData,
    highImpactRec: { recommendation: "no", reasons: [] }, onSetHighImpact: () => {},
    resolvedRmf: { profile, effectiveOverall: "on_track", isProposal: true },
    rmfOverriding: false, setRmfOverriding: () => {}, rmfOverrideNote: "", setRmfOverrideNote: () => {}, onConfirmRmf: () => {}, onOverrideRmf: () => {},
    governanceApplicableCount: 3, draftedByPlumb: 2, confirmedByReviewer: 0, byName: "", byEmail: "", onGovernanceSaved: async () => {},
    onApprove: () => {}, onRequestInfo: () => {}, onReject: () => {}, comment: "", onCommentChange: () => {}, onSend: () => {},
    sendDisabled: true, onDraftWithPlumb: () => {}, draftDisabled: true,
    onSaveHighImpactAnswer: async () => true, onSaveRmfAnswer: async () => true,
    ownIdea,
  }
}
const btn = (el: Element, text: string) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement

describe("FIX-23 #3: no one decides their own idea", () => {
  it("ES2, own idea: Approve and Reject are disabled, the line shows, Request info stays open", () => {
    const el = render(<ReviewProcess {...props(es2, true)} />)
    expect(btn(el, "Approve").disabled).toBe(true)
    expect(btn(el, "Reject").disabled).toBe(true)
    expect(btn(el, "Request info").disabled).toBe(false)
    expect(el.textContent).toContain(LINE)
  })

  it("ES2, someone else's idea: Approve and Reject are enabled and no line shows", () => {
    const el = render(<ReviewProcess {...props(es2, false)} />)
    expect(btn(el, "Approve").disabled).toBe(false)
    expect(btn(el, "Reject").disabled).toBe(false)
    expect(el.textContent).not.toContain(LINE)
  })

  it("uspto, doc and dow: nothing changes", () => {
    for (const t of [uspto, doc, dow]) {
      const el = render(<ReviewProcess {...props(t, true)} onSaveHighImpactAnswer={undefined} onSaveRmfAnswer={undefined} />)
      expect(btn(el, "Approve").disabled).toBe(false)
      expect(btn(el, "Reject").disabled).toBe(false)
      expect(el.textContent).not.toContain(LINE)
    }
  })
})
