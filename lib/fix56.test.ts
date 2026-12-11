// FIX-56: the "Risk review" fact follows the reviewer's four risk answers once they are saved as confirmed. ES2 only.

import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { initialFormData } from "@/lib/steps"
import { buildRiskFacts } from "@/components/submissions/record-facts"
import { buildRmfProfileReviewPatch, buildRmfProfileSnapshotPatch, resolveRmfProfile } from "@/lib/rmfProfileReview"
import { RMF_OVERALL_LABELS } from "@/lib/nistRmf"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { Submission } from "@/lib/submissions"

const ANSWERS = { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" }
const risk = { level: "low" as const, word: "Low", reason: "Low risk." }
const who = { byName: "Alan Brooks", byEmail: "alan@example.test", at: "2026-12-03T15:00:00.000Z" }

/** An idea sent (snapshot taken before any answer), then answered by the reviewer. */
function sent(base: Record<string, unknown>, answers: Record<string, string>, decision?: "confirmed" | "overridden", notes?: string): Submission {
  const sentFd = { ...initialFormData, ...base } as Record<string, unknown>
  const snapshot = buildRmfProfileSnapshotPatch(sentFd as never, es2)
  const s = { id: "es2-x", submittedAt: "2026-12-03T14:00:00.000Z", status: "in_review", formData: { ...sentFd, ...snapshot } } as unknown as Submission
  const fd = { ...(s.formData as unknown as Record<string, unknown>), ...answers }
  if (decision === "confirmed") Object.assign(fd, buildRmfProfileReviewPatch("confirmed", snapshot.rmfProfileSnapshot, { ...who, notes }))
  if (decision === "overridden") Object.assign(fd, buildRmfProfileReviewPatch("overridden", snapshot.rmfProfileSnapshot, { ...who, overriddenOverall: "at_risk", notes }))
  return { ...s, formData: fd } as unknown as Submission
}
const reviewFact = (s: Submission, tenant = es2) => buildRiskFacts(s, tenant, resolveRmfProfile(s, tenant), risk).find((f) => f.label === "Risk review")

describe("FIX-56: the Risk review fact follows the four answers", () => {
  it("an idea sent from scratch, answered and confirmed, reads On track", () => {
    const f = reviewFact(sent({ useCaseTitle: "Briefs" }, ANSWERS, "confirmed"))
    expect(f?.value).toBe("On track")
    expect(f?.tone).toBe("healthy")
  })

  it("Dana's saved sample draft, sent, answered and confirmed, reads On track", () => {
    const draft = es2SeedSubmissions.find((s) => s.id === "es2-atr-guidance-briefs-draft")!
    const f = reviewFact(sent({ ...draft.formData, reviewStatus: "submitted" }, ANSWERS, "confirmed"))
    expect(f?.value).toBe("On track")
  })

  it("keeps the reason line as the saved answer gives it", () => {
    expect(reviewFact(sent({}, ANSWERS, "confirmed", "No personal data.\nMore"))?.reason).toBe("No personal data.")
  })

  it("no reviewer answer: still Risk not assessed yet", () => {
    const f = reviewFact(sent({}, ANSWERS))
    expect(f?.value).toBe(RMF_OVERALL_LABELS.unknown)
  })

  it("an overridden answer keeps the reviewer's pick", () => {
    const f = reviewFact(sent({}, ANSWERS, "overridden"))
    expect(f?.value).toBe("At risk")
    expect(f?.tone).toBe("alert")
  })

  it("one risk question unanswered: unchanged", () => {
    const f = reviewFact(sent({}, { ...ANSWERS, aiModelSourcing: "" }, "confirmed"))
    expect(f?.value).toBe(RMF_OVERALL_LABELS.unknown)
  })

  it("a higher level shows with its tone", () => {
    const f = reviewFact(sent({}, { ...ANSWERS, involvesSensitiveData: "yes" }, "confirmed"))
    expect(f?.value).toBe("Needs attention")
    expect(f?.tone).toBe("attention")
  })

  it("uspto, doc and dow: the one fact still shows the stored read, whatever the answers", () => {
    for (const t of [uspto, doc, dow]) {
      const s = sent({}, ANSWERS, "confirmed")
      const rmf = resolveRmfProfile(s, t)
      const facts = buildRiskFacts(s, t, rmf, risk)
      expect(facts).toHaveLength(1)
      expect(facts[0].value).toBe(RMF_OVERALL_LABELS[rmf.effectiveOverall])
      expect(facts[0].reason).toBe(rmf.profile.rationale)
    }
  })
})
