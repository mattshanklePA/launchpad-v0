// FIX-22: the reviewer's risk questions on the risk step (ES2 only), and the approval rule that counts them.

import { describe, it, expect, vi } from "vitest"
import { act } from "react"
import { ReviewProcess, type ReviewProcessProps } from "./review-process"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { render } from "@/components/cockpit/test-utils"
import { initialFormData } from "@/lib/steps"
import { buildReviewSteps, type ReviewStepKey } from "@/lib/reviewSteps"
import { riskStepSettled, fieldsStepSettled } from "@/lib/riskQuestions"
import { computeRmfProfile } from "@/lib/nistRmf"
import { readReviewerStep } from "@/lib/reviewerDecision"
import type { TenantConfig } from "@/lib/tenant"

vi.mock("@/lib/tenant", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/tenant")>()
  const { es2: tenant } = await import("@/lib/tenant/es2")
  return { ...real, getTenant: () => tenant }
})
vi.mock("@/app/actions", () => ({ draftGovernanceFields: async () => ({}) }))

const submission = { id: "es2-new", submittedAt: "2026-12-03T14:00:00.000Z", status: "in_review", formData: { ...initialFormData, useCaseTitle: "Train schedule helper" } } as never
const answered = { ...initialFormData, involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" } as typeof initialFormData

function props(tenant: TenantConfig, key: ReviewStepKey, extra: Partial<ReviewProcessProps> = {}, fd = initialFormData): ReviewProcessProps {
  const profile = computeRmfProfile({ ...fd, stageOfDevelopment: "pilot" } as never, tenant)
  return {
    submission, tenant, status: "in_review", reviewerName: "Alan", busy: false, setBusy: () => {}, assistantName: "Plumb",
    steps: buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: true, rmfEnabled: true, rmfSettled: false, governanceSettled: true, dispositionSettled: false }),
    currentStepKey: key, onNavigateStep: () => {}, clusterAllMembers: [], onClusterDecided: () => {}, fd,
    highImpactRec: { recommendation: "no", reasons: [] }, onSetHighImpact: () => {},
    resolvedRmf: { profile: { ...profile, overall: "on_track" }, effectiveOverall: "on_track", isProposal: true },
    rmfOverriding: false, setRmfOverriding: () => {}, rmfOverrideNote: "", setRmfOverrideNote: () => {}, onConfirmRmf: () => {}, onOverrideRmf: () => {},
    governanceApplicableCount: 3, draftedByPlumb: 2, confirmedByReviewer: 0, byName: "", byEmail: "", onGovernanceSaved: async () => {},
    onApprove: () => {}, onRequestInfo: () => {}, onReject: () => {}, comment: "", onCommentChange: () => {}, onSend: () => {},
    sendDisabled: true, onDraftWithPlumb: () => {}, draftDisabled: true,
    onSaveHighImpactAnswer: async () => true, onSaveRmfAnswer: async () => true,
    ...extra,
  }
}
const radios = (el: Element) => Array.from(el.querySelectorAll<HTMLInputElement>('input[type="radio"]'))
const byName = (el: Element, name: string, value: string) => radios(el).find((r) => r.name === name && r.value === value)!
const button = (el: Element, text: string) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement
const click = (b: Element) => act(() => (b as HTMLElement).click())
const clickAsync = (b: Element) => act(async () => (b as HTMLElement).click())

describe("FIX-22 #1: the risk questions on the risk step", () => {
  it("ES2 shows a 'Risk questions' block with the four questions, nothing selected when nothing is on record", () => {
    const el = render(<ReviewProcess {...props(es2, "rmf")} />)
    const block = el.querySelector('[data-review="risk-questions"]')!
    expect(block.textContent).toContain("Risk questions")
    for (const q of ["Does it use personal or sensitive data?", "Does the AI's output drive a decision about a person?", "Is a person required to review every output before anyone acts on it?", "Where was the AI model built?"]) {
      expect(block.textContent).toContain(q)
    }
    expect(block.textContent).toContain("Built in the U.S.")
    expect(Array.from(block.querySelectorAll<HTMLInputElement>("input")).some((r) => r.checked)).toBe(false)
    expect(block.querySelector('[data-review="plumb-draft"]')).toBeNull()
    // The block sits above "Your answer".
    expect(el.textContent!.indexOf("Risk questions")).toBeLessThan(el.textContent!.indexOf("Your answer"))
  })

  it("a submission's answer is prefilled and marked Plumb's draft until the reviewer touches it", () => {
    const el = render(<ReviewProcess {...props(es2, "rmf", {}, { ...initialFormData, involvesSensitiveData: "no" })} />)
    expect(byName(el, "risk-involvesSensitiveData", "no").checked).toBe(true)
    expect(el.querySelectorAll('[data-review="plumb-draft"]')).toHaveLength(1)
    expect(el.querySelector('[data-review="plumb-draft"]')!.textContent).toBe("Not confirmed yet")
    click(byName(el, "risk-involvesSensitiveData", "yes"))
    expect(el.querySelector('[data-review="plumb-draft"]')).toBeNull()
  })

  it("saving the step saves the four answers with the existing answer", async () => {
    const save = vi.fn(async () => true)
    const el = render(<ReviewProcess {...props(es2, "rmf", { onSaveRmfAnswer: save })} />)
    click(byName(el, "risk-involvesSensitiveData", "no"))
    click(byName(el, "risk-aiDecisionalImpact", "no"))
    click(byName(el, "risk-aiHumanReview", "yes"))
    click(byName(el, "risk-aiModelSourcing", "american_built"))
    // Plumb's own level, read from the four answers (FIX-39), so no reason is needed.
    const suggested = readReviewerStep("rmf", answered, es2).suggestion
    expect(suggested).toBe("on_track")
    click(byName(el, "rmf-answer", suggested))
    await clickAsync(button(el, "Save and go to step"))
    expect(save).toHaveBeenCalledWith(suggested, undefined, { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" })
  })

  it("answers alone are saved when the level is already on record and the questions changed", async () => {
    const save = vi.fn(async () => true)
    const base = props(es2, "rmf", { onSaveRmfAnswer: save })
    const el = render(<ReviewProcess {...base} />)
    click(byName(el, "risk-aiHumanReview", "yes"))
    await clickAsync(button(el, "Save and go to step"))
    expect(save).toHaveBeenCalledWith(null, undefined, { aiHumanReview: "yes" })
  })

  it("uspto, doc and dow show no risk questions", () => {
    for (const t of [uspto, doc, dow]) {
      const el = render(<ReviewProcess {...props(t, "rmf")} />)
      expect(el.querySelector('[data-review="risk-questions"]')).toBeNull()
      expect(el.textContent).not.toContain("Risk questions")
    }
  })
})

describe("FIX-22 #2: Approve counts what a reviewer can do", () => {
  const steps = (rmf: boolean, gov: boolean) =>
    buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: true, rmfEnabled: true, rmfSettled: rmf, governanceSettled: gov, dispositionSettled: false })

  it("risk step saved but one question blank: Approve is disabled and the line names the risk step", () => {
    const fd = { ...answered, aiModelSourcing: "" } as typeof initialFormData
    const el = render(<ReviewProcess {...props(es2, "disposition", { steps: steps(riskStepSettled(true, fd), true) }, fd)} />)
    expect(button(el, "Approve").disabled).toBe(true)
    expect(el.textContent).toContain("Answer the risk framework step first.")
  })

  it("risk step saved and all four answered, inventory saved with fields empty: Approve is enabled", () => {
    const el = render(<ReviewProcess {...props(es2, "disposition", { steps: steps(riskStepSettled(true, answered), fieldsStepSettled({ complete: false, saved: true })) }, answered)} />)
    expect(button(el, "Approve").disabled).toBe(false)
    expect(el.textContent).not.toContain("step first.")
  })
})
