// F7-3 (#346): the words and rules behind the ES2 review step screen. Pure, no
// I/O. Read only where `features.reviewerDecides` is on (ES2); the other
// tenants' review screens do not import this.

import { hasEnoughWords, NONE_YET, REASON_REQUIRED_MESSAGE } from "@/lib/reviewerDecision"
import { RMF_OVERALL_LABELS, type RmfProfile, type RmfRiskLevel } from "@/lib/nistRmf"
import type { HighImpactResult } from "@/lib/highImpactDetermination"
import type { ReviewStepKey } from "@/lib/reviewSteps"
import type { RiskLevel } from "@/lib/riskProfile"
import type { TenantCopy } from "@/lib/tenant/types"

export type StepChoice = { value: string; label: string }

export const NEEDS_ATTENTION_UNKNOWN = "Plumb could not tell what is missing. Read the submission."

export const HIGH_IMPACT_LABELS: Record<string, string> = {
  high_impact: "High-impact",
  presumed_not_high_impact: "Presumed, but not high-impact",
  not_high_impact: "Not high-impact",
}

/** Today's three high-impact answers, in today's order and words. */
export function highImpactChoices(): StepChoice[] {
  return ["high_impact", "presumed_not_high_impact", "not_high_impact"].map((value) => ({ value, label: HIGH_IMPACT_LABELS[value] }))
}

/** The risk levels a reviewer can answer with. "Unassessed" is offered only when that is what Plumb suggests, so confirming it is possible. */
export function rmfChoices(suggestion: string): StepChoice[] {
  const levels: RmfRiskLevel[] = ["on_track", "attention", "at_risk"]
  if (suggestion === "unknown") levels.push("unknown")
  return levels.map((value) => ({ value, label: RMF_OVERALL_LABELS[value] }))
}

export type StepSaveDecision =
  | { kind: "go" }
  | { kind: "save"; answer: string; reason: string | undefined }
  | { kind: "need_reason"; message: string }

/**
 * What "Save and go to step N" does. Nothing chosen, or the answer already on
 * record: move on and write nothing. A choice that differs from Plumb's needs a
 * reason of a few words: until it has one, nothing is saved.
 */
export function decideStepSave(input: { suggestion: string; saved: string; chosen: string | null; reason: string }): StepSaveDecision {
  const { suggestion, saved, chosen } = input
  if (chosen === null || chosen === saved) return { kind: "go" }
  const reason = input.reason.trim()
  if (chosen !== suggestion && !hasEnoughWords(reason)) return { kind: "need_reason", message: REASON_REQUIRED_MESSAGE }
  return { kind: "save", answer: chosen, reason: chosen !== suggestion ? reason : undefined }
}

/** The saved answer as a radio value, or null while there is none. */
export const savedAnswerOrNull = (answer: string): string | null => (answer === NONE_YET ? null : answer)

/**
 * One line saying what needs attention on the risk framework step, taken from
 * the profile's own flags. Null when the state is not "needs attention".
 */
export function needsAttentionLine(profile: RmfProfile, state: RmfRiskLevel, label = "Needs attention:"): string | null {
  if (state !== "attention") return null
  const flags = profile.flags.map((f) => f.trim()).filter(Boolean)
  if (flags.length === 0) return NEEDS_ATTENTION_UNKNOWN
  const first = flags[0].replace(/^[A-Za-z]+:\s*/, "")
  return `${label} ${first}${flags.length > 1 ? ` (and ${flags.length - 1} more)` : ""}`
}

/** The anchor the "See what is missing" link opens: the list of missing risk steps on step 2. */
export const RISK_MISSING_ANCHOR = "risk-missing"

/**
 * FIX-36 (ES2): every missing risk step by name, one per entry, instead of "(and N more)".
 * Null when the state is not "needs attention" or there is one step or none (the one-line form says it).
 */
export function missingRiskSteps(profile: RmfProfile, state: RmfRiskLevel): string[] | null {
  if (state !== "attention") return null
  const flags = profile.flags.map((f) => f.trim()).filter(Boolean)
  return flags.length > 1 ? flags : null
}

export type StepAdvice = { suggests: string | null; reasons: string[]; notSure: string | null }

export type StepAdviceInput = {
  highImpact?: Pick<HighImpactResult, "recommendation" | "reasons">
  rmf?: { profile: RmfProfile }
  /** Inventory fields: how many apply, and how many Plumb drafted. */
  fields?: { applicable: number; drafted: number }
}

/** Plumb's advice for one step, from what the record already holds. A step with nothing to suggest returns all-empty. */
export function stepAdvice(step: ReviewStepKey, input: StepAdviceInput): StepAdvice {
  const none: StepAdvice = { suggests: null, reasons: [], notSure: null }
  if (step === "high_impact" && input.highImpact) {
    return {
      suggests: input.highImpact.recommendation === "yes" ? HIGH_IMPACT_LABELS.high_impact : HIGH_IMPACT_LABELS.not_high_impact,
      reasons: input.highImpact.reasons.slice(0, 3),
      notSure: null,
    }
  }
  if (step === "rmf" && input.rmf) {
    const { profile } = input.rmf
    return {
      suggests: RMF_OVERALL_LABELS[profile.overall],
      reasons: [profile.rationale].filter(Boolean),
      notSure: profile.overall === "unknown" ? "there is too little in the submission to assess the risk framework." : null,
    }
  }
  if (step === "governance" && input.fields && input.fields.drafted > 0) {
    const { applicable, drafted } = input.fields
    return {
      suggests: `a draft for ${drafted} of ${applicable} fields`,
      reasons: [],
      notSure:
        drafted < applicable
          ? `${applicable - drafted === 1 ? "1 field has" : `${applicable - drafted} fields have`} no draft. Fill ${applicable - drafted === 1 ? "it" : "them"} in or leave ${applicable - drafted === 1 ? "it" : "them"} empty.`
          : null,
    }
  }
  return none
}

/**
 * FIX-39 (ES2): Plumb's one line of advice on the Decide step, built from the three saved steps.
 * Advice only: nothing is chosen for the reviewer. Empty (no advice yet) until high impact, the
 * four risk answers and the inventory fields are all saved, and on every site whose copy has no words for it.
 * Approve unless the idea is high impact or high risk, then ask for more information.
 */
export function decideAdvice(
  copy: Pick<
    TenantCopy,
    | "stepDecideApprove" | "stepDecideAsk" | "stepDecideReasonLine" | "stepDecideRiskLow" | "stepDecideRiskMedium" | "stepDecideRiskHigh"
    | "stepDecideImpactNot" | "stepDecideImpactYes" | "stepDecideFieldsSet" | "stepDecideFieldsOpen"
  >,
  input: { risk: RiskLevel; highImpact: string; fieldsSet: boolean },
): StepAdvice {
  const none: StepAdvice = { suggests: null, reasons: [], notSure: null }
  if (!copy.stepDecideApprove || !copy.stepDecideReasonLine) return none
  if (input.risk === "unknown" || !input.highImpact || input.highImpact === NONE_YET) return none
  const isHighImpact = input.highImpact === "high_impact"
  const riskWord = { low: copy.stepDecideRiskLow, medium: copy.stepDecideRiskMedium, high: copy.stepDecideRiskHigh }[input.risk]
  const line = copy.stepDecideReasonLine
    .replace("{risk}", riskWord)
    .replace("{impact}", isHighImpact ? copy.stepDecideImpactYes : copy.stepDecideImpactNot)
    .replace("{fields}", input.fieldsSet ? copy.stepDecideFieldsSet : copy.stepDecideFieldsOpen)
  const approve = input.risk !== "high" && !isHighImpact
  return { suggests: `${approve ? copy.stepDecideApprove : copy.stepDecideAsk}.`, reasons: [line], notSure: null }
}
