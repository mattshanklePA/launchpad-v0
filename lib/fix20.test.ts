// FIX-20: the history line for "Update a step", the activity wording, and the ES2 home words.

import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { applyNextStepChange, getTrack, historyLine, type NextStep } from "@/lib/nextSteps"
import { buildActivity } from "@/lib/activity"
import { kpiMeaningLine } from "@/components/dashboard/kpi-card-data"
import { buildKpiCards } from "@/components/dashboard/department-dashboard-data"
import { initialFormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { DashboardMetrics } from "@/lib/dashboard/metrics"

const P = { name: "Pat", email: "pat@example.test" }
const NOW = "2026-12-03T15:00:00.000Z"
const start: NextStep = {
  track: "build_in_house", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
  decidedBy: P, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z", suggested: null,
  history: [{ at: "2026-11-20T15:00:00.000Z", by: P, from: null, to: "build_in_house", reason: "" }],
}

describe("FIX-20 #5: Update a step is not logged as a move", () => {
  it("writes the track and the steps done, using the track's own step keys", () => {
    const keys = (applyNextStepChange(start, { type: "update", stepsDone: [] }, P, NOW) as { ok: true; nextStep: NextStep }).nextStep
    expect(keys.history.at(-1)!.to).toBe("build_in_house")
    const stepKeys = getTrack("build_in_house").steps.map((s) => s.key)
    const r = applyNextStepChange(start, { type: "update", stepsDone: stepKeys.slice(0, 2) }, P, NOW)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const e = r.nextStep.history.at(-1)!
    const copy = tenantCopy(es2)
    expect(historyLine(e, copy)).toBe(`Step done: ${getTrack("build_in_house").steps.slice(0, 2).map((x) => x.label).join(", ")}`)
  })

  it("adds the milestone when it changed", () => {
    const r = applyNextStepChange(start, { type: "update", milestone: { text: "Demo", due: "2026-12-30" } }, P, NOW)
    if (!r.ok) throw new Error("refused")
    const line = historyLine(r.nextStep.history.at(-1)!, tenantCopy(es2))
    expect(line).toBe("Milestone set: Demo, 30 Dec")
  })

  it("leaves a real move as a move", () => {
    const r = applyNextStepChange(start, { type: "set_track", track: "buy" }, P, NOW)
    if (!r.ok) throw new Error("refused")
    expect(historyLine(r.nextStep.history.at(-1)!, tenantCopy(es2))).toBeNull()
  })

  it("has the key in the shared defaults", () => {
    for (const t of [uspto, doc, dow, es2]) expect(tenantCopy(t).nsHistoryUpdated).toContain("{track}")
  })
})

function decided(withReason: boolean): Submission {
  return {
    id: "es2-atr-x", submittedAt: "2026-11-01T00:00:00.000Z", status: "approved",
    formData: {
      ...initialFormData, submitterName: "Andre",
      comments: [{ id: "c1", authorName: "Avery Lang", authorRole: "reviewer", body: withReason ? "Fine." : "Hello", createdAt: "2026-12-01T10:00:30.000Z" }],
      bureauSignoff: { signedOffAt: "2026-12-01T10:00:31.000Z", signedOffByName: "Avery Lang", signedOffByEmail: "a@x.test", bureau: "atr", decision: "approved" },
    },
  } as unknown as Submission
}

describe("FIX-20 #6: words", () => {
  it("activity: the reason typed with the decision reads 'wrote the reason'", () => {
    const labels = buildActivity(decided(true), es2).map((e) => e.label)
    expect(labels).toContain("Avery Lang wrote the reason")
    expect(labels).not.toContain("Avery Lang replied")
  })
  it("activity: a comment well before the decision stays 'replied'", () => {
    const s = decided(true)
    ;(s.formData as unknown as { comments: { createdAt: string }[] }).comments[0].createdAt = "2026-11-02T10:00:00.000Z"
    expect(buildActivity(s, es2).map((e) => e.label)).toContain("Avery Lang replied")
  })
  it("activity: the shared default key is set for every site, and uspto/doc/dow still say 'replied' with no board", () => {
    for (const t of [uspto, doc, dow, es2]) expect(tenantCopy(t).activityReasonWritten).toContain("{name}")
    for (const t of [uspto, dow]) expect(buildActivity(decided(true), t).map((e) => e.label)).toContain("Avery Lang replied")
  })

  it("Decision Center card: singular for 1", () => {
    const c = tenantCopy(es2)
    expect(c.homeDecisionCenterBoardOne.replace("{cleared}", "1")).toMatch(/^1 cleared idea,/)
    expect(c.homeDecisionCenterBoard.replace("{cleared}", "9")).toMatch(/^9 cleared ideas,/)
  })

  const metrics = {
    pipelineStatus: { total: 42 }, readiness: { ready: 3, total: 5 }, highImpact: { count: 7 }, ombReportability: { reportable: 1, consolidated: 0, individual: 1, review: 0 },
    crossBureauDuplicates: { clusterCount: 2, pendingCount: 1 }, awaitingSignoff: { count: 0 }, rmfRollup: { at_risk: 5, attention: 16, on_track: 0, unknown: 0 },
  } as unknown as DashboardMetrics

  it("ES2 home cards say ideas, and the two cards are renamed", () => {
    const cards = buildKpiCards(metrics, true, true, es2)
    const hi = cards.find((c) => c.id === "high-impact")!
    const rmf = cards.find((c) => c.id === "rmf")!
    expect(hi.label).toBe("Flagged for a high-impact check")
    expect(rmf.label).toBe("Risk review not done")
    expect(kpiMeaningLine(hi, undefined, es2)).toBe("ideas to check for high impact")
    expect(kpiMeaningLine({ ...hi, value: 1 }, undefined, es2)).toBe("idea to check for high impact")
    expect(kpiMeaningLine(rmf, undefined, es2)).toBe("ideas still need a reviewer's risk answers")
    expect(kpiMeaningLine({ id: "pipeline", label: "x", value: 4 }, undefined, es2)).toBe("ideas in the pipeline")
    expect(kpiMeaningLine({ id: "duplicates", label: "x", value: 2 }, undefined, es2)).toMatch(/look-alike ideas/)
    for (const id of ["pipeline", "duplicates", "high-impact", "rmf"]) expect(kpiMeaningLine({ id, label: "x", value: 3 }, undefined, es2)).not.toMatch(/use case/)
  })

  it("the shared defaults are unchanged for uspto, doc and dow", () => {
    for (const t of [uspto, doc, dow]) {
      const hi = buildKpiCards(metrics, true, true, t).find((c) => c.id === "high-impact")!
      expect(hi.label).toBe("Recommended high-impact")
      expect(kpiMeaningLine(hi, undefined, t)).toBe("use cases recommended as high-impact")
      expect(kpiMeaningLine({ id: "rmf", label: "x", value: 21 }, undefined, t)).toBe("use cases need attention on the risk framework")
    }
    expect(kpiMeaningLine({ id: "high-impact", label: "x", value: 2 })).toBe("use cases recommended as high-impact")
    expect(tenantCopy(doc).rmfAtRiskLabel).toBe("RMF at risk")
  })
})
