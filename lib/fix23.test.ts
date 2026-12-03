// FIX-23: the risk review line agrees with the saved answer, Plumb's footer agrees
// with the page, and no one decides their own idea. ES2 only.

import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { initialFormData } from "@/lib/steps"
import { computeRmfProfile } from "@/lib/nistRmf"
import { buildRiskFacts } from "@/components/submissions/record-facts"
import { plumbLine, pageHasAttention } from "@/lib/dashboard/plumbLine"
import { isOwnIdea } from "@/lib/reviewSteps"
import type { Submission } from "@/lib/submissions"
import type { ResolvedRmfProfile } from "@/lib/rmfProfileReview"

const idea = { id: "es2-x", submittedAt: "2026-12-03T14:00:00.000Z", status: "in_review", ownerEmail: "alan.brooks@example.test", formData: { ...initialFormData } } as unknown as Submission
const unknownProfile = computeRmfProfile({ ...initialFormData } as never, es2)
const risk = { level: "low" as const, word: "Low", reason: "Low risk." }
const review = (notes?: string, level: "on_track" | "attention" = "on_track") =>
  ({
    profile: unknownProfile,
    effectiveOverall: level,
    isProposal: false,
    review: { decision: "overridden", proposedOverall: "unknown", overriddenOverall: level, notes, byName: "Alan Brooks", byEmail: "alan.brooks@example.test", at: "2026-12-03T15:00:00.000Z" },
  }) as ResolvedRmfProfile
const reviewLine = (rmf: ResolvedRmfProfile | null, tenant = es2) => buildRiskFacts(idea, tenant, rmf, risk).find((f) => f.label === "Risk review")?.reason

describe("FIX-23 #1: the Risk review line matches the saved answer", () => {
  it("shows the reviewer's reason, not 'Not enough is filled in yet'", () => {
    const line = reviewLine(review("No personal data"))
    expect(line).toBe("No personal data")
    expect(line).not.toContain("Not enough is filled in yet")
  })

  it("trims the reason to one line", () => {
    expect(reviewLine(review("  First line.\nSecond line.  "))).toBe("First line.")
  })

  it("with no reason, uses the standard line for that answer", () => {
    expect(reviewLine(review(undefined, "on_track"))).toBe(tenantCopy(es2).rmfOnTrackRationale)
    expect(reviewLine(review("   ", "attention"))).toBe(tenantCopy(es2).rmfPartialRationale)
  })

  it("'Not enough is filled in yet' shows only while no reviewer answer is saved", () => {
    expect(reviewLine({ profile: unknownProfile, effectiveOverall: "unknown", isProposal: true })).toContain("Not enough is filled in yet")
  })

  it("uspto, doc and dow: the one fact still carries the profile's own line", () => {
    for (const t of [uspto, doc, dow]) {
      const f = buildRiskFacts(idea, t, review("No personal data"), risk)
      expect(f).toHaveLength(1)
      expect(f[0].reason).toBe(unknownProfile.rationale)
    }
  })
})

describe("FIX-23 #2: Plumb's footer agrees with the page", () => {
  it("ES2: one Attention card and one item wanting a reviewer reads the Attention line", () => {
    const line = plumbLine(false, 1, es2, true)
    expect(line).toBe("See the items marked Attention above.")
    expect(line).not.toContain("Nothing is blocked")
    expect(line).not.toContain("Nothing needs attention")
  })

  it("ES2: nothing at Attention keeps today's lines", () => {
    expect(plumbLine(false, 1, es2, false)).toBe("Nothing is blocked. 1 item wants a reviewer when you have time.")
    expect(plumbLine(false, 0, es2, false)).toBe("Nothing needs attention. Every idea is inside its gates.")
  })

  it("counts a card, an action item or a row at Attention or worse", () => {
    expect(pageHasAttention({ cards: [{ status: "warning" }] })).toBe(true)
    expect(pageHasAttention({ items: [{ severity: "critical" }] })).toBe(true)
    expect(pageHasAttention({ rows: [{ statusKeystone: "attention" }] })).toBe(true)
    expect(pageHasAttention({ cards: [{ status: "healthy" }], items: [{ severity: "info" }], rows: [{ statusKeystone: "healthy" }] })).toBe(false)
  })

  it("uspto, doc and dow keep today's lines whatever the page says", () => {
    for (const t of [uspto, doc, dow]) {
      expect(plumbLine(false, 1, t, true)).toBe("Nothing is blocked. 1 item wants a reviewer when you have time.")
      expect(plumbLine(false, 0, t, true)).toBe(`${tenantCopy(t).nothingNeedsAttention}. Every use case is inside its gates.`)
    }
  })
})

describe("FIX-23 #3: no one decides their own idea", () => {
  it("is true for a reviewer who sent the idea, whatever the email's case", () => {
    expect(isOwnIdea(idea, { role: "reviewer", email: "Alan.Brooks@example.test" })).toBe(true)
  })
  it("is false for someone else's idea, for an admin, and with no email", () => {
    expect(isOwnIdea(idea, { role: "reviewer", email: "sam@example.test" })).toBe(false)
    expect(isOwnIdea(idea, { role: "admin", email: "alan.brooks@example.test" })).toBe(false)
    expect(isOwnIdea(idea, { role: "reviewer", email: "" })).toBe(false)
  })
  it("the line is ES2 only", () => {
    expect(tenantCopy(es2).ownIdeaLine).toBe("You sent this idea, so another reviewer in your office decides it.")
    for (const t of [uspto, doc, dow]) expect(tenantCopy(t).ownIdeaLine).toBe("")
  })
})
