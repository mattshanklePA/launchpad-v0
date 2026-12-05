// FIX-22: a new idea gets a risk level when the reviewer answers the risk
// questions, the approval rule counts what a reviewer can do, a new idea leads
// the reviewer's "Do this first", and Plumb's footer agrees with the page. ES2 only.

import { describe, it, expect, beforeEach } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { initialFormData } from "@/lib/steps"
import { computeRiskProfile } from "@/lib/riskProfile"
import { decidedRiskFact } from "@/lib/portfolioReport"
import { buildReviewSteps, missingBeforeApproval } from "@/lib/reviewSteps"
import {
  RISK_QUESTION_KEYS,
  buildRiskAnswersPatch,
  fieldsStepSettled,
  prefillRiskAnswers,
  riskAnswersComplete,
  riskQuestionList,
  riskStepSettled,
} from "@/lib/riskQuestions"
import { getDashboardActions } from "@/lib/dashboard/actions"
import { buildActionItems } from "@/components/dashboard/department-dashboard-data"
import { sortActionItemsBySeverity } from "@/components/dashboard/action-center-data"
import { plumbLine } from "@/lib/dashboard/plumbLine"
import { setCachedUsers } from "@/lib/dataCache"
import type { Submission } from "@/lib/submissions"
import type { DashboardMetrics } from "@/lib/dashboard/metrics"

const newIdea = (formData: Record<string, unknown> = {}): Submission =>
  ({ id: "es2-new", submittedAt: "2026-12-03T14:00:00.000Z", status: "approved", businessUnit: "atr", formData: { ...initialFormData, useCaseTitle: "Train schedule helper", ...formData } }) as unknown as Submission

describe("FIX-22 #1: the risk level comes from the reviewer's four answers", () => {
  it("a new ES2 idea with the four questions unanswered reads Not assessed", () => {
    const s = newIdea()
    expect(computeRiskProfile(s.formData).level).toBe("unknown")
    expect(decidedRiskFact(s, es2)!.value).toBe("Not assessed")
  })

  it("after the reviewer saves no, no, yes, built in the U.S., the level is low and the record says Low", () => {
    const patch = buildRiskAnswersPatch(
      { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" },
      initialFormData,
    )
    const s = newIdea(patch)
    expect(computeRiskProfile(s.formData).level).toBe("low")
    const fact = decidedRiskFact(s, es2)!
    expect(fact.value).toBe("Low")
    expect(fact.reason).toBe(tenantCopy(es2).portfolioReasonLow)
  })

  it("the patch holds only answers that changed and are not blank", () => {
    const fd = { ...initialFormData, involvesSensitiveData: "no" as const }
    expect(buildRiskAnswersPatch({ involvesSensitiveData: "no", aiDecisionalImpact: "yes", aiHumanReview: "", aiModelSourcing: "" }, fd)).toEqual({ aiDecisionalImpact: "yes" })
  })

  it("asks four questions in plain words and names no vendor or model", () => {
    const list = riskQuestionList(tenantCopy(es2))
    expect(list.map((q) => q.key)).toEqual([...RISK_QUESTION_KEYS])
    expect(list.map((q) => q.question)).toEqual([
      "Does it use personal or sensitive data?",
      "Does the AI's output drive a decision about a person?",
      "Is a person required to review every output before anyone acts on it?",
      "Where was the AI model built?",
    ])
    expect(list[3].options.map((o) => o.value)).toEqual(["american_built", "open_source_us", "foreign", "unknown"])
    expect(list[0].options.map((o) => o.label)).toEqual(["Yes", "No"])
  })

  it("prefill: a submission answer shows as Plumb's draft; blanks stay empty", () => {
    const p = prefillRiskAnswers({ ...initialFormData, involvesSensitiveData: "no" })
    expect(p.involvesSensitiveData).toEqual({ value: "no", draft: true })
    expect(p.aiHumanReview).toEqual({ value: "", draft: false })
  })

  it("prefill: Plumb's own proposal fills a blank, and the submission wins when both have a value", () => {
    const draft = { aiModelSourcing: { value: "foreign", rationale: "" }, involvesSensitiveData: { value: "yes", rationale: "" } }
    const p = prefillRiskAnswers({ ...initialFormData, involvesSensitiveData: "no" }, draft)
    expect(p.aiModelSourcing).toEqual({ value: "foreign", draft: true })
    expect(p.involvesSensitiveData.value).toBe("no")
  })

  it("the other sites ask nothing: their copy has no risk questions", () => {
    for (const t of [uspto, doc, dow]) expect(tenantCopy(t).riskQTitle).toBe("")
    expect(tenantCopy(es2).riskQTitle).toBe("Risk questions")
  })
})

const stepsFor = (rmf: boolean, gov: boolean) =>
  buildReviewSteps({ hasCluster: false, clusterSettled: true, highImpactSettled: true, rmfEnabled: true, rmfSettled: rmf, governanceSettled: gov, dispositionSettled: false })

describe("FIX-22 #2: the approval rule counts what a reviewer can do", () => {
  const all = { ...initialFormData, involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" } as typeof initialFormData

  it("the risk step is answered only when saved and all four questions have an answer", () => {
    expect(riskAnswersComplete(all)).toBe(true)
    expect(riskAnswersComplete({ ...all, aiHumanReview: "" })).toBe(false)
    expect(riskStepSettled(true, all)).toBe(true)
    expect(riskStepSettled(true, { ...all, aiHumanReview: "" })).toBe(false)
    expect(riskStepSettled(false, all)).toBe(false)
  })

  it("with the risk step saved but one question blank, the gate names the risk step", () => {
    expect(missingBeforeApproval(stepsFor(riskStepSettled(true, { ...all, aiModelSourcing: "" }), true))).toBe("rmf")
    expect(missingBeforeApproval(stepsFor(riskStepSettled(true, all), true))).toBeNull()
  })

  it("the inventory step is answered once saved, even with two fields empty", () => {
    expect(fieldsStepSettled({ complete: false, saved: true })).toBe(true)
    expect(fieldsStepSettled({ complete: false, saved: false })).toBe(false)
    expect(fieldsStepSettled({ complete: true, saved: false })).toBe(true)
    expect(missingBeforeApproval(stepsFor(true, fieldsStepSettled({ complete: false, saved: true })))).toBeNull()
  })
})

const idea = (id: string, submittedAt: string, over: Partial<Submission> = {}): Submission =>
  ({ id, submittedAt, status: "submitted", businessUnit: "atr", formData: { ...initialFormData, useCaseTitle: `Idea ${id}`, submitterEmail: "dana@example.gov" } as never, ...over }) as Submission

const emptyMetrics = {
  crossBureauDuplicates: { clusterCount: 0, pendingCount: 0 },
  awaitingSignoff: { count: 0, total: 0 },
  ombReportability: { reportable: 0, excluded: 0, review: 0, consolidated: 0, individual: 0 },
} as unknown as DashboardMetrics
const ATR = { level: "bureau", businessUnit: "atr" } as const

describe("FIX-22 #3: a new idea tells its reviewer", () => {
  beforeEach(() => setCachedUsers([]))

  it("an AT&R reviewer with one submitted AT&R idea sees '1 new idea to review' first, linked to its review screen", () => {
    const subs = [idea("es2-a", "2026-12-03T14:00:00.000Z")]
    const actions = getDashboardActions(ATR, subs, es2)
    const items = sortActionItemsBySeverity(buildActionItems(emptyMetrics, true, actions, es2))
    expect(items[0].title).toBe("1 new idea to review")
    expect(items[0].href).toBe("/submissions/es2-a")
  })

  // FIX-45 (5 Dec): the newest first, so the idea just sent is one click away ("Open the newest").
  it("says how many and links the newest first; an idea in review counts, a decided one does not", () => {
    const subs = [
      idea("late", "2026-12-03T14:00:00.000Z"),
      idea("old", "2026-12-01T09:00:00.000Z", { status: "in_review" }),
      idea("done", "2026-11-20T09:00:00.000Z", { status: "approved" }),
    ]
    const items = sortActionItemsBySeverity(buildActionItems(emptyMetrics, true, getDashboardActions(ATR, subs, es2), es2))
    expect(items[0].title).toBe("2 new ideas to review")
    expect(items[0].href).toBe("/submissions/late")
    expect(items[0].actionLabel).toBe("Open the newest")
  })

  it("it leads even over an overlap group that is waiting", () => {
    const subs = [idea("es2-a", "2026-12-03T14:00:00.000Z")]
    const metrics = { ...emptyMetrics, crossBureauDuplicates: { clusterCount: 1, pendingCount: 1 } } as unknown as DashboardMetrics
    const items = sortActionItemsBySeverity(buildActionItems(metrics, true, getDashboardActions(ATR, subs, es2), es2))
    expect(items[0].id).toBe("new-ideas-to-review")
    expect(items.some((i) => i.id === "duplicates")).toBe(true)
  })

  it("uspto, doc and dow get no such item", () => {
    const subs = [idea("es2-a", "2026-12-03T14:00:00.000Z")]
    for (const t of [uspto, doc, dow]) {
      expect(getDashboardActions(ATR, subs, t).some((a) => a.kind === "new_to_review")).toBe(false)
      expect(buildActionItems(emptyMetrics, true, getDashboardActions(ATR, subs, t), t).some((i) => i.id === "new-ideas-to-review")).toBe(false)
    }
  })
})

describe("FIX-22 #4: Plumb's footer agrees with the page", () => {
  it("ES2 with an Attention card on the page: the footer does not say 'Nothing needs attention'", () => {
    const line = plumbLine(false, 0, es2, true)
    expect(line).toBe("See the items marked Attention above.")
    expect(line).not.toContain("Nothing needs attention")
  })

  it("ES2 with nothing at attention keeps today's line, with 'idea' for 'use case'", () => {
    expect(plumbLine(false, 0, es2, false)).toBe("Nothing needs attention. Every idea is inside its gates.")
  })

  it("uspto, doc and dow keep today's line whatever the cards say", () => {
    for (const t of [uspto, doc, dow]) {
      expect(plumbLine(false, 0, t, true)).toBe(`${tenantCopy(t).nothingNeedsAttention}. Every use case is inside its gates.`)
    }
  })
})
