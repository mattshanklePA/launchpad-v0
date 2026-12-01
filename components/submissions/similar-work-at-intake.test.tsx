// F9-3 (#373): the read-only "Similar work found at intake" section. ES2 only.

import { describe, it, expect, vi } from "vitest"
import { SimilarWorkAtIntake } from "./similar-work-at-intake"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { buildReviewSteps, type ReviewStepKey } from "@/lib/reviewSteps"
import type { TenantConfig } from "@/lib/tenant"
import { ReviewerRail } from "./reviewer-rail"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { render } from "@/components/cockpit/test-utils"
import { initialFormData } from "@/lib/steps"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"

vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))

const withCheck = (check?: unknown) => ({ ...initialFormData, ...(check ? { reuseCheck: check } : {}) }) as never

const different = {
  choice: "mine_different",
  matches: [{ id: "tool-meeting-notes", title: "Meeting notes capture" }, { id: "tool-ticket-router", title: "Service ticket router" }],
  differenceText: "Ours redacts names before anything is shared.",
  at: "2026-08-01T00:00:00.000Z",
}

describe("SimilarWorkAtIntake", () => {
  it("shows the titles, the choice and the text", () => {
    const el = render(<SimilarWorkAtIntake formData={withCheck(different)} tenant={es2} />)
    expect(el.textContent).toContain("Similar work found at intake")
    expect(el.textContent).toContain("Meeting notes capture")
    expect(el.textContent).toContain("Service ticket router")
    expect(el.textContent).toContain("The submitter chose:")
    expect(el.textContent).toContain("Ours redacts names before anything is shared.")
    expect(el.textContent).not.toContain("No similar work was flagged at intake")
  })

  it("use that: no difference text is shown", () => {
    const el = render(<SimilarWorkAtIntake formData={withCheck({ choice: "use_that", matches: [{ id: "tool-closeout-checker", title: "Contract file closeout checker" }], at: "x" })} tenant={es2} />)
    expect(el.textContent).toContain("The submitter chose:")
    expect(el.textContent).not.toContain("How is it different?")
  })

  it("no reuseCheck: says it was not checked", () => {
    const el = render(<SimilarWorkAtIntake formData={withCheck()} tenant={es2} />)
    expect(el.textContent).toContain("Similar work found at intake")
    expect(el.textContent).toContain("No similar work was flagged at intake")
    expect(el.textContent).not.toContain("The submitter chose:")
  })

  it("is read-only: no inputs or buttons", () => {
    const el = render(<SimilarWorkAtIntake formData={withCheck(different)} tenant={es2} />)
    expect(el.querySelectorAll("input, textarea, button, select")).toHaveLength(0)
  })

  it.each([["uspto", uspto], ["doc", doc], ["dow", dow]])("%s: does not render", (_n, tenant) => {
    const el = render(<SimilarWorkAtIntake formData={withCheck(different)} tenant={tenant} />)
    expect(el.textContent).toBe("")
    expect(render(<SimilarWorkAtIntake formData={withCheck()} tenant={tenant} />).textContent).toBe("")
  })
})

const reviewProps = (tenant: TenantConfig, key: ReviewStepKey): ReviewProcessProps => ({
  submission: sub(withCheck()), tenant, status: "in_review", reviewerName: "Avery", busy: false, setBusy: () => {}, assistantName: "Plumb",
  steps: buildReviewSteps({ hasCluster: false, clusterSettled: false, highImpactSettled: false, rmfEnabled: false, rmfSettled: false, governanceSettled: false, dispositionSettled: false }),
  currentStepKey: key, onNavigateStep: () => {}, clusterAllMembers: [], onClusterDecided: () => {}, fd: initialFormData,
  highImpactRec: { recommendation: "yes", reasons: ["r1", "r2", "r3"] }, onSetHighImpact: () => {}, resolvedRmf: null, rmfOverriding: false,
  setRmfOverriding: () => {}, rmfOverrideNote: "", setRmfOverrideNote: () => {}, onConfirmRmf: () => {}, onOverrideRmf: () => {},
  governanceApplicableCount: 3, draftedByPlumb: 2, confirmedByReviewer: 0, byName: "", byEmail: "", onGovernanceSaved: async () => {},
  onApprove: () => {}, onRequestInfo: () => {}, onReject: () => {}, comment: "", onCommentChange: () => {}, onSend: () => {}, sendDisabled: true,
  onDraftWithPlumb: () => {}, draftDisabled: true, onSaveHighImpactAnswer: async () => true, onSaveRmfAnswer: async () => true,
} as unknown as ReviewProcessProps)
const sub = (fd: unknown) => ({ id: "x", submittedAt: "2026-08-18T00:00:00.000Z", status: "in_review", formData: fd }) as never

describe("where the section appears", () => {
  it("the record page rail shows it on ES2 and not on doc", () => {
    const a = render(<ReviewerRail submission={sub(withCheck(different))} tenant={es2} activity={[]} />)
    expect(a.textContent).toContain("Similar work found at intake")
    const b = render(<ReviewerRail submission={sub(withCheck(different))} tenant={doc} activity={[]} />)
    expect(b.textContent).not.toContain("Similar work found at intake")
  })

  it("the review step screen shows it on ES2, read-only, and not on doc", () => {
    const base = reviewProps(es2, "high_impact")
    const a = render(<ReviewProcess {...base} submission={sub(withCheck(different))} />)
    expect(a.textContent).toContain("Similar work found at intake")
    expect(a.textContent).toContain("Meeting notes capture")
    expect(a.querySelector('[data-review="similar-work-at-intake"]')!.querySelectorAll("input, button, textarea")).toHaveLength(0)
    const b = render(<ReviewProcess {...base} submission={sub(withCheck())} />)
    expect(b.textContent).toContain("No similar work was flagged at intake")
    const c = render(<ReviewProcess {...reviewProps(doc, "high_impact")} submission={sub(withCheck(different))} />)
    expect(c.textContent).not.toContain("Similar work found at intake")
  })

  it("seed: two ES2 ideas carry a reuseCheck with real tool ids", () => {
    const toolIds = new Set((es2.toolsInUse ?? []).map((t) => t.id))
    const withIt = es2SeedSubmissions.filter((s) => (s.formData as unknown as Record<string, unknown>).reuseCheck)
    expect(withIt).toHaveLength(2)
    const checks = withIt.map((s) => (s.formData as unknown as { reuseCheck: { choice: string; matches: { id: string; title: string }[]; differenceText?: string } }).reuseCheck)
    expect(checks.map((c) => c.choice).sort()).toEqual(["mine_different", "use_that"])
    for (const c of checks) for (const m of c.matches) {
      expect(toolIds.has(m.id)).toBe(true)
      expect(m.title).toBe(es2.toolsInUse!.find((t) => t.id === m.id)!.name)
    }
    expect(checks.find((c) => c.choice === "mine_different")!.differenceText!.length).toBeGreaterThan(10)
  })
})
