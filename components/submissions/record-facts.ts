// FIX-20: the facts the ES2 record shows in its header and in its decision box, built in one place
// so the words and the order can be tested. Presentation only: every value is one the page already has.

import type { KeyFact } from "@/components/submissions/record-cockpit"
import { riskForIdea } from "@/lib/portfolioReport"
import { RMF_OVERALL_LABELS } from "@/lib/nistRmf"
import type { ResolvedRmfProfile } from "@/lib/rmfProfileReview"
import type { TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantCopy } from "@/lib/tenant/types"
import type { Submission } from "@/lib/submissions"
import type { FormData } from "@/lib/steps"
import { confirmedRiskOverall, rmfProfileFromRiskAnswers, withConfirmedRiskOverall } from "@/lib/riskQuestions"
import type { RiskLevel } from "@/lib/riskProfile"

type Tone = KeyFact["tone"]
const RISK_TONE: Record<RiskLevel, Tone> = { high: "alert", medium: "attention", low: "healthy", unknown: "neutral" }

/**
 * ES2's "Risk review" line. Once a reviewer has saved an answer: their reason (first line), else the standard
 * line for that answer. Until then: the profile's own line.
 */
function savedAnswerLine(rmf: ResolvedRmfProfile, copy: TenantCopy, fd: Partial<FormData>): string {
  if (!rmf.review) return rmf.profile.rationale
  const reason = (rmf.review.notes ?? "").trim().split(/\r?\n/)[0].trim()
  if (reason) return reason
  // FIX-57: when the level comes from the four answers, the line is that rule's own sentence.
  if (confirmedRiskOverall(rmf, fd)) return rmfProfileFromRiskAnswers(rmf.profile, fd).rationale
  const o = rmf.effectiveOverall
  return o === "on_track" ? copy.rmfOnTrackRationale : o === "attention" ? copy.rmfPartialRationale : o === "at_risk" ? copy.rmfAtRiskRationale : rmf.profile.rationale
}

function rmfFact(label: string, rmf: ResolvedRmfProfile, reason: string = rmf.profile.rationale): KeyFact {
  const o = rmf.effectiveOverall
  return {
    label,
    value: RMF_OVERALL_LABELS[o],
    reason,
    tag: true,
    tone: o === "on_track" ? "healthy" : o === "attention" ? "attention" : o === "at_risk" ? "alert" : "neutral",
  }
}

/**
 * The header's risk facts on a record in review. With the cockpit look on (ES2): "Risk level" is the
 * idea's own level and one-sentence reason, the same as the report; the framework's status is its own
 * "Risk review" fact. Everywhere else: the one "Risk level" fact that shows the framework's status.
 */
export function buildRiskFacts(
  sub: Submission,
  tenant: TenantConfig,
  rmf: ResolvedRmfProfile | null,
  risk: { level: RiskLevel; word: string; reason: string } = riskForIdea(sub, tenant),
): KeyFact[] {
  const copy = tenantCopy(tenant)
  if (!tenant.features.cockpitLook) return rmf ? [rmfFact(copy.recordFactRiskLevel, rmf)] : []
  return [
    {
      label: copy.recordFactRiskLevel,
      value: risk.level === "unknown" ? copy.riskLevelNotAssessed : risk.word,
      reason: risk.level === "unknown" ? undefined : risk.reason,
      tag: true,
      tone: RISK_TONE[risk.level],
    },
    // FIX-56: a confirmed answer with all four risk questions answered shows the level those answers give.
    ...(rmf ? [rmfFact(copy.recordFactRiskReview, withConfirmedRiskOverall(rmf, sub.formData), savedAnswerLine(rmf, copy, sub.formData))] : []),
  ]
}

export type DecidedFactsInput = {
  copy: TenantCopy
  decision: "approved" | "rejected"
  decidedByName?: string
  decidedByUnitShort?: string
  risk: { label: string; value: string; reason: string; tone: Tone } | null
  /** Already formatted for display. */
  decidedAtText?: string
  /** Already worded ("3 days"); undefined leaves "Decided in" out. */
  daysText?: string
  locked: boolean
  reversibilityText: string
}

/**
 * The decision box on a decided record. Row 1: Decision, Decided by, Date. Row 2: Risk, on its own full
 * width. Last row: Decided in and Lock. A fact the record does not have is left out.
 */
export function buildDecidedFacts(i: DecidedFactsInput): KeyFact[] {
  const { copy } = i
  return [
    { role: "decision", label: copy.decisionFactDecision, value: i.decision === "approved" ? "Approved" : copy.decisionRejectedWord, tag: true, tone: i.decision === "approved" ? "healthy" : "alert" },
    ...(i.decidedByName ? [{ label: copy.decisionFactBy, value: `${i.decidedByName}${i.decidedByUnitShort ? ` · ${i.decidedByUnitShort}` : ""}` }] : []),
    ...(i.decidedAtText ? [{ label: copy.decisionFactDate, value: i.decidedAtText }] : []),
    ...(i.risk ? [{ ...i.risk, role: "risk" as const, tag: true, wide: true }] : []),
    ...(i.decidedAtText && i.daysText !== undefined ? [{ label: copy.decisionFactDays, value: i.daysText }] : []),
    { label: copy.decisionFactLock, value: i.reversibilityText },
    // MOCK-3: the lock sits on the right of the decision panel as its own tag.
    ...(i.locked ? [{ role: "lock" as const, label: copy.decisionFactLock, value: copy.decisionLockedTag, tag: true, tone: "neutral" as const }] : []),
  ]
}
