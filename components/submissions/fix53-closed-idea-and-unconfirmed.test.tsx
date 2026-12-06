// FIX-53 (ES2): a closed idea does not tell someone to follow a record they cannot open,
// and an unconfirmed risk answer is not called a draft.

import { describe, it, expect, vi, beforeEach } from "vitest"
import type { Submission } from "@/lib/submissions"
import { render } from "@/components/cockpit/test-utils"
import { MemberCombinedRecord } from "@/components/submissions/combined-panels"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { es2 } from "@/lib/tenant/es2"
import { initialFormData } from "@/lib/steps"
import { buildReviewSteps } from "@/lib/reviewSteps"
import { computeRmfProfile } from "@/lib/nistRmf"

const visible = vi.hoisted(() => ({ ids: [] as string[] }))

vi.mock("@/lib/tenant", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/tenant")>()
  const { es2: tenant } = await import("@/lib/tenant/es2")
  return { ...real, getTenant: () => tenant }
})
vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))
vi.mock("@/lib/auth", () => ({ getSession: () => ({ email: "avery@es2.demo", name: "Avery", role: "admin" }) }))
vi.mock("@/lib/combineClient", () => ({ sendCombine: async () => ({ told: [] }) }))
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }))
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}))
vi.mock("@/lib/submissions", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/submissions")>()
  return { ...real, getSubmissions: () => visible.ids.map((id) => ({ id })) }
})

const member = {
  id: "m1",
  submittedAt: "2026-10-01T10:00:00Z",
  status: "in_review",
  formData: {
    ...initialFormData,
    useCaseTitle: "Member idea",
    submitterName: "Sam",
    submitterOffice: "Army Test Office",
    combinedInto: {
      combinedId: "c1", title: "The combined idea", leadOfficeId: "other-office", ownerName: "Riley Owner",
      decidedBy: "Avery", decidedAt: "2026-12-01T10:00:00Z", reason: "Same work",
    },
  },
} as unknown as Submission

describe("FIX-53 #1: the member record of a combined idea", () => {
  beforeEach(() => { visible.ids = [] })

  it("someone who cannot open the combined idea is told it belongs to another office, not to follow it", () => {
    const el = render(<MemberCombinedRecord sub={member} />)
    const text = el.textContent!
    expect(text).toMatch(/The combined idea now belongs to .+\. Its owner is Riley Owner\. This record stays here, read only, and is counted once, inside the combined idea\./)
    expect(text).not.toContain("Follow the combined idea")
    expect(el.querySelector('a[href="/submissions/c1"]')).toBeNull()
  })

  it("someone who can open it sees the old line and the link, as today", () => {
    visible.ids = ["c1"]
    const el = render(<MemberCombinedRecord sub={member} />)
    expect(el.textContent).toContain("Follow the combined idea from now on. Its owner is Riley Owner")
    expect(el.textContent).not.toContain("now belongs to")
    expect(el.querySelector('a[href="/submissions/c1"]')).not.toBeNull()
  })
})

describe("FIX-53 #2: an unconfirmed risk answer", () => {
  it("shows 'Not confirmed yet' and not the word draft", () => {
    const fd = { ...initialFormData, involvesSensitiveData: "no" } as typeof initialFormData
    const submission = { id: "es2-new", submittedAt: "2026-12-03T14:00:00.000Z", status: "in_review", formData: { ...fd, useCaseTitle: "Train schedule helper" } } as never
    const profile = computeRmfProfile({ ...fd, stageOfDevelopment: "pilot" } as never, es2)
    const props = {
          submission, tenant: es2, status: "in_review", reviewerName: "Alan", busy: false, setBusy: () => {}, assistantName: "Plumb",
          steps: buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: true, rmfEnabled: true, rmfSettled: false, governanceSettled: true, dispositionSettled: false }),
          currentStepKey: "rmf", onNavigateStep: () => {}, clusterAllMembers: [], onClusterDecided: () => {}, fd,
          highImpactRec: { recommendation: "no", reasons: [] }, onSetHighImpact: () => {},
          resolvedRmf: { profile: { ...profile, overall: "on_track" }, effectiveOverall: "on_track", isProposal: true },
          rmfOverriding: false, setRmfOverriding: () => {}, rmfOverrideNote: "", setRmfOverrideNote: () => {}, onConfirmRmf: () => {}, onOverrideRmf: () => {},
          governanceApplicableCount: 3, draftedByPlumb: 2, confirmedByReviewer: 0, byName: "", byEmail: "", onGovernanceSaved: async () => {},
          onApprove: () => {}, onRequestInfo: () => {}, onReject: () => {}, comment: "", onCommentChange: () => {}, onSend: () => {},
          sendDisabled: true, onDraftWithPlumb: () => {}, draftDisabled: true,
          onSaveHighImpactAnswer: async () => true, onSaveRmfAnswer: async () => true,
    } as unknown as ReviewProcessProps
    const el = render(<ReviewProcess {...props} />)
    const block = el.querySelector('[data-review="risk-questions"]')!
    expect(block.textContent).toContain("Not confirmed yet")
    expect(block.textContent!.toLowerCase()).not.toContain("draft")
  })
})
