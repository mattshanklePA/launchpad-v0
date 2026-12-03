// FIX-22 (ES2 only): the four risk questions a reviewer answers on the risk
// framework step. Their answers are the four fields `computeRiskProfile` reads,
// so answering them is what gives a new idea its risk level. Pure, no I/O. The
// words come from the tenant's copy; the other sites have none, so nothing shows.

import type { FormData } from "@/lib/steps"
import type { TenantCopy } from "@/lib/tenant/types"
import type { GovernanceFieldDraft } from "@/lib/governanceCapture"

export const RISK_QUESTION_KEYS = ["involvesSensitiveData", "aiDecisionalImpact", "aiHumanReview", "aiModelSourcing"] as const
export type RiskQuestionKey = (typeof RISK_QUESTION_KEYS)[number]

export type RiskQuestion = { key: RiskQuestionKey; question: string; options: { value: string; label: string }[] }

/** The four questions in the order a reviewer reads them, with their options in plain words. */
export function riskQuestionList(copy: TenantCopy): RiskQuestion[] {
  const yesNo = [
    { value: "yes", label: copy.riskQYes },
    { value: "no", label: copy.riskQNo },
  ]
  return [
    { key: "involvesSensitiveData", question: copy.riskQPii, options: yesNo },
    { key: "aiDecisionalImpact", question: copy.riskQDecision, options: yesNo },
    { key: "aiHumanReview", question: copy.riskQReview, options: yesNo },
    {
      key: "aiModelSourcing",
      question: copy.riskQSourcing,
      options: [
        { value: "american_built", label: copy.riskQSrcUs },
        { value: "open_source_us", label: copy.riskQSrcOpen },
        { value: "foreign", label: copy.riskQSrcForeign },
        { value: "unknown", label: copy.riskQSrcUnknown },
      ],
    },
  ]
}

export type RiskAnswers = Record<RiskQuestionKey, string>

const text = (v: unknown): string => (typeof v === "string" ? v : "")

/**
 * What each question starts with. The submission's answer where it has one, else Plumb's
 * proposal; marked a draft while it is not yet the reviewer's own. Blank where neither has one.
 */
export function prefillRiskAnswers(
  fd: Partial<FormData>,
  plumbDraft?: GovernanceFieldDraft | null,
): Record<RiskQuestionKey, { value: string; draft: boolean }> {
  const out = {} as Record<RiskQuestionKey, { value: string; draft: boolean }>
  for (const key of RISK_QUESTION_KEYS) {
    const value = text(fd[key]) || text(plumbDraft?.[key]?.value)
    out[key] = { value, draft: value !== "" }
  }
  return out
}

/** True when all four questions have an answer on the record. */
export function riskAnswersComplete(fd: Partial<FormData>): boolean {
  return RISK_QUESTION_KEYS.every((k) => text(fd[k]) !== "")
}

/** The patch that saves the reviewer's answers: only those that are filled in and differ from the record. */
export function buildRiskAnswersPatch(selected: Partial<RiskAnswers>, fd: Partial<FormData>): Record<string, string> {
  const patch: Record<string, string> = {}
  for (const key of RISK_QUESTION_KEYS) {
    const v = text(selected[key])
    if (v !== "" && v !== text(fd[key])) patch[key] = v
  }
  return patch
}

/** ES2: the risk framework step is answered when its answer is saved and all four questions have an answer. */
export function riskStepSettled(answerSaved: boolean, fd: Partial<FormData>): boolean {
  return answerSaved && riskAnswersComplete(fd)
}

/** ES2: the inventory fields step is answered once it has been saved, even with optional fields left empty. */
export function fieldsStepSettled(input: { complete: boolean; saved: boolean }): boolean {
  return input.complete || input.saved
}
