// FIX-39 (ES2): the submitter's success measure carries through, no "use case" for submitters,
// Plumb keeps up on the risk and Decide steps, the scoped report knows its decided groups.
import { describe, it, expect, vi } from "vitest"
import { render } from "@/components/cockpit/test-utils"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { ReviewerRail } from "@/components/submissions/reviewer-rail"
import { ReportView } from "@/components/report/report-view"
import { outcomeMeasureText } from "./outcomeMeasure"
import { readReviewerStep } from "./reviewerDecision"
import { decideStepSave, decideAdvice } from "./reviewStepScreen"
import { rmfProfileFromRiskAnswers } from "./riskQuestions"
import { computeRmfProfile } from "./nistRmf"
import { buildReportResponse } from "./portfolioReportApi"
import { es2SeedSubmissions } from "./seedSubmissionsEs2"
import { es2 } from "./tenant/es2"
import { doc } from "./tenant/doc"
import { uspto } from "./tenant/uspto"
import { dow } from "./tenant/dow"
import { tenantCopy } from "./tenant/copy"
import type { Submission } from "./submissions"
import type { SessionClaims } from "./session/token"

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}))

const IMPACT = "Fewer repeat questions in the month after new guidance arrives, and briefs out within two working days."

describe("FIX-39 #1: the expected business impact carries through", () => {
  it("ES2 reads the business impact where no outcome metric is written; a written metric wins", () => {
    expect(outcomeMeasureText({ businessValue: IMPACT }, es2)).toBe(IMPACT)
    expect(outcomeMeasureText({ businessValueSummary: IMPACT }, es2)).toBe(IMPACT)
    expect(outcomeMeasureText({ businessValue: IMPACT, successMetrics: "Briefs in 2 days" }, es2)).toBe("Briefs in 2 days")
    expect(outcomeMeasureText({}, es2)).toBe("")
  })
  it("uspto, doc and dow keep today's reading (no fall back)", () => {
    for (const t of [uspto, doc, dow]) expect(outcomeMeasureText({ businessValue: IMPACT }, t)).toBe("")
  })
  it("the Success measures box under the next step shows it", () => {
    const sub = {
      id: "i1", submittedAt: "2026-10-01T15:00:00.000Z",
      formData: { reviewStatus: "approved", businessValue: IMPACT, bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, nextStep: { track: "build_in_house", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: { name: "A", email: "a@x-gov.test" }, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-12-01T15:00:00.000Z", suggested: null, history: [{ at: "2026-11-20T15:00:00.000Z", from: null, to: "build_in_house", by: { name: "A", email: "a@x-gov.test" }, reason: "" }] } } as never,
    } as Submission
    const c = render(<NextStepSection submission={sub} viewer={{ role: "admin", email: "a@x-gov.test" }} tenant={es2} now="2026-12-04T15:00:00.000Z" />)
    const boxes = Array.from(c.querySelectorAll('[data-ns="box"]')).map((b) => b.textContent)
    expect(boxes[0]).toBe(`Success measures${IMPACT}`)
  })
  it("the right-hand Outcome metric shows it", () => {
    const sub = { id: "i1", submittedAt: "2026-10-01T15:00:00.000Z", formData: { businessValue: IMPACT } as never } as Submission
    const c = render(<ReviewerRail submission={sub} tenant={es2} activity={[]} />)
    expect(c.textContent).toContain(`Outcome metric${IMPACT}`)
    expect(c.textContent).not.toContain("Outcome metricNot yet set")
  })
  it("the right-hand panel on doc still says Not yet set", () => {
    const sub = { id: "i1", submittedAt: "2026-10-01T15:00:00.000Z", formData: { businessValue: IMPACT } as never } as Submission
    const c = render(<ReviewerRail submission={sub} tenant={doc} activity={[]} />)
    expect(c.textContent).toContain("Outcome metricNot yet set")
  })
})

describe("FIX-39 #2: no use case for submitters", () => {
  it("ES2 words: Cleared idea, and an idea in the withheld question", () => {
    expect(tenantCopy(es2).stageClearedLabel).toBe("Cleared idea")
    expect(tenantCopy(es2).isWithheldQuestion).toBe("Should this AI idea be withheld from public reporting?")
  })
  it("uspto, doc and dow keep the shared words", () => {
    for (const t of [uspto, doc, dow]) {
      expect(tenantCopy(t).stageClearedLabel).toBe("Use Case")
      expect(tenantCopy(t).isWithheldQuestion).toBe("Should this AI use case be withheld from public reporting?")
    }
  })
})

const ANSWERS = { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" }
describe("FIX-39 #3: Plumb's risk suggestion follows the four answers", () => {
  // What the profile saved at submission says: it cannot know the four answers.
  const blank = { stageOfDevelopment: "idea", useCaseTitle: "x", rmfProfileSnapshot: { functions: {}, overall: "unknown", rationale: "r", flags: [] } } as never
  it("ES2: with none answered Plumb still says not assessed", () => {
    expect(readReviewerStep("rmf", blank, es2).suggestion).toBe("unknown")
  })
  it("ES2: three of four answers change nothing", () => {
    const { aiModelSourcing, ...three } = ANSWERS
    void aiModelSourcing
    expect(readReviewerStep("rmf", { ...(blank as object), ...three }, es2).suggestion).toBe("unknown")
  })
  it("ES2: No, No, Yes, Built in the U.S. suggests On track, so choosing On track needs no reason", () => {
    const read = readReviewerStep("rmf", { ...(blank as object), ...ANSWERS }, es2)
    expect(read.suggestion).toBe("on_track")
    expect(decideStepSave({ suggestion: read.suggestion, saved: read.answer, chosen: "on_track", reason: "" })).toEqual({ kind: "save", answer: "on_track", reason: undefined })
  })
  it("ES2: medium and high risk read Needs attention and At risk", () => {
    const base = computeRmfProfile({ stageOfDevelopment: "idea" } as never, es2)
    expect(rmfProfileFromRiskAnswers(base, { ...ANSWERS, involvesSensitiveData: "yes" } as never).overall).toBe("attention")
    expect(rmfProfileFromRiskAnswers(base, { ...ANSWERS, aiModelSourcing: "foreign" } as never).overall).toBe("at_risk")
  })
  it("doc: the suggestion is not re-read from the answers", () => {
    expect(readReviewerStep("rmf", { ...(blank as object), ...ANSWERS }, doc).suggestion).toBe("unknown")
  })
})

describe("FIX-39 #4: Plumb advises on the Decide step", () => {
  const copy = tenantCopy(es2)
  it("Low risk, not high impact, fields set: Suggests Approve with the reason line", () => {
    expect(decideAdvice(copy, { risk: "low", highImpact: "not_high_impact", fieldsSet: true })).toEqual({
      suggests: "Approve.", reasons: ["Low risk, not high impact, inventory fields set."], notSure: null,
    })
  })
  it("high impact or high risk asks for more information instead; nothing is chosen for the reviewer", () => {
    expect(decideAdvice(copy, { risk: "low", highImpact: "high_impact", fieldsSet: true }).suggests).toBe("Ask for more information.")
    expect(decideAdvice(copy, { risk: "high", highImpact: "not_high_impact", fieldsSet: false }).reasons[0]).toBe("High risk, not high impact, inventory fields not all set.")
  })
  it("no advice until high impact and the risk answers are saved", () => {
    expect(decideAdvice(copy, { risk: "unknown", highImpact: "not_high_impact", fieldsSet: true }).suggests).toBeNull()
    expect(decideAdvice(copy, { risk: "low", highImpact: "", fieldsSet: true }).suggests).toBeNull()
  })
  it("doc, uspto and dow have no words for it, so no advice", () => {
    for (const t of [doc, uspto, dow]) expect(decideAdvice(tenantCopy(t), { risk: "low", highImpact: "not_high_impact", fieldsSet: true }).suggests).toBeNull()
  })
})

describe("FIX-39 #5: the scoped report knows a decided group", () => {
  const NOW = Date.parse("2026-12-10T17:00:00Z")
  const alan = { userId: "u", email: "alan@es2.demo", name: "Alan", role: "reviewer", businessUnit: "atr", office: null, iat: 0, exp: 0 } as SessionClaims
  const GROUP = ["es2-digitalmarket-vendor-past-performance", "es2-logfin-supplier-past-performance", "es2-bts-supplier-risk-scoring"]
  const decided = (decision: "consolidated" | "keep_separate", combine: boolean): Submission[] =>
    es2SeedSubmissions.map((s) =>
      GROUP.includes(s.id)
        ? ({
            ...s,
            formData: {
              ...s.formData,
              rationalization: { clusterId: GROUP.slice().sort()[0], decision, decidedBy: "A", decidedAt: "2026-12-04T15:00:00.000Z" },
              ...(combine ? { reviewStatus: "combined", combinedInto: { combinedId: "c1", reason: "Same", previousStatus: "submitted" } } : {}),
            },
          } as unknown as Submission)
        : s,
    )
  const panelText = (subs: Submission[], tenant = es2) => {
    const r = buildReportResponse(subs, alan, tenant, null, NOW)
    if (r.status !== 200) throw new Error("no report")
    return render(<ReportView data={r.body} tenant={tenant} />).querySelectorAll('[data-cockpit="measure-panel"]')[2].textContent ?? ""
  }
  it("a group combined today reads 0, waiting, 1 combined; not No look-alike ideas found", () => {
    const t = panelText(decided("consolidated", true))
    expect(t).toContain("0waiting · 1 combined")
    expect(t).not.toContain("No look-alike ideas found")
  })
  it("a group kept separate reads 0 waiting, 1 kept separate", () => {
    expect(panelText(decided("keep_separate", false))).toContain("0waiting · 1 kept separate")
  })
  it("with no group at all it still says No look-alike ideas found", () => {
    const t = panelText(es2SeedSubmissions.filter((s) => !GROUP.includes(s.id)))
    expect(t).toContain("No look-alike ideas found.")
  })
})
