// FIX-57: the "Risk review" word and the reason line under it agree. ES2 and the demo site (cockpit look).

import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { demo } from "@/lib/tenant/demo"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { initialFormData } from "@/lib/steps"
import { buildRiskFacts } from "@/components/submissions/record-facts"
import { buildRmfProfileReviewPatch, buildRmfProfileSnapshotPatch, resolveRmfProfile } from "@/lib/rmfProfileReview"
import { RMF_OVERALL_LABELS } from "@/lib/nistRmf"
import { rmfProfileFromRiskAnswers } from "@/lib/riskQuestions"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { Submission } from "@/lib/submissions"

const ANSWERS = { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" }
const risk = { level: "low" as const, word: "Low", reason: "Low risk." }
const who = { byName: "Alan Brooks", byEmail: "alan@example.test", at: "2026-12-03T15:00:00.000Z" }

function sent(answers: Record<string, string>, notes?: string): Submission {
  const sentFd = { ...initialFormData, useCaseTitle: "Briefs" } as Record<string, unknown>
  const snapshot = buildRmfProfileSnapshotPatch(sentFd as never, es2)
  const fd = { ...sentFd, ...snapshot, ...answers, ...buildRmfProfileReviewPatch("confirmed", snapshot.rmfProfileSnapshot, { ...who, notes }) }
  return { id: "es2-x", submittedAt: "2026-12-03T14:00:00.000Z", status: "in_review", formData: fd } as unknown as Submission
}
const reviewFact = (s: Submission, tenant = es2) => buildRiskFacts(s, tenant, resolveRmfProfile(s, tenant), risk).find((f) => f.label === tenantCopy(tenant).recordFactRiskReview)

describe("FIX-57: the Risk review reason follows the four answers", () => {
  for (const tenant of [es2, demo]) {
    describe(tenant.id ?? "tenant", () => {
      it("confirmed, four answers, no note: the four-answer rule's own sentence", () => {
        const s = sent(ANSWERS)
        const stored = resolveRmfProfile(s, tenant)!
        const expected = rmfProfileFromRiskAnswers(stored.profile, s.formData as never).rationale
        const f = reviewFact(s, tenant)
        expect(f?.reason).toBe(expected)
        expect(f?.reason).not.toBe(stored.profile.rationale)
        expect(f?.reason).not.toMatch(/Not enough is filled in/)
      })

      it("the same idea with a typed note: the note", () => {
        expect(reviewFact(sent(ANSWERS, "No personal data.\nMore"), tenant)?.reason).toBe("No personal data.")
      })
    })
  }

  it("every approved ES2 sample idea: no standard sentence from a different level than the word", () => {
    const copy = tenantCopy(es2)
    const standard: Record<string, string> = { on_track: copy.rmfOnTrackRationale, attention: copy.rmfPartialRationale, at_risk: copy.rmfAtRiskRationale }
    const approved = es2SeedSubmissions.filter((s) => (s.formData as { reviewStatus?: string }).reviewStatus === "approved" || s.status === "approved")
    expect(approved.length).toBeGreaterThan(0)
    for (const s of approved) {
      const rmf = resolveRmfProfile(s, es2)
      if (!rmf) continue
      const f = buildRiskFacts(s, es2, rmf, risk).find((x) => x.label === copy.recordFactRiskReview)!
      const level = Object.entries(RMF_OVERALL_LABELS).find(([, w]) => w === f.value)?.[0]
      for (const [lv, sentence] of Object.entries(standard)) {
        if (lv !== level) expect(f.reason, s.id).not.toBe(sentence)
      }
    }
  })

  it("uspto, doc and dow: unchanged", () => {
    for (const t of [uspto, doc, dow]) {
      const s = sent(ANSWERS)
      const rmf = resolveRmfProfile(s, t)
      const facts = buildRiskFacts(s, t, rmf, risk)
      expect(facts).toHaveLength(1)
      expect(facts[0].reason).toBe(rmf.profile.rationale)
    }
  })
})
