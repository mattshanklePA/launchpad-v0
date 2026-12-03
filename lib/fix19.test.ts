// FIX-19: what an executive reads. One name per overlap group, no code words on
// the record, a "most common reason" only when a reason repeats, the risk on the
// decided record, the decider's own office, an Owner list that says who people
// are, plain ES2 home words, and sample numbers to compare on.

import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { buildPortfolioReport, riskTopReasonLine, decidedRiskFact } from "@/lib/portfolioReport"
import { overlapGroupName, clusterDuplicates, getRationalization } from "@/lib/rationalization"
import { getKpiDrilldown } from "@/lib/dashboard/drilldown"
import { buildActionItems } from "@/components/dashboard/department-dashboard-data"
import { drilldownFooterHint } from "@/components/dashboard/kpi-card-data"
import { optionLabel, humanizeOptionValue } from "@/lib/optionLabel"
import { deciderOfficeId } from "@/lib/bureauSignoff"
import { ownerOptionLabel, sortOwners, personFromUser } from "@/lib/nextSteps"
import { getStatus } from "@/lib/reviewWorkflow"
import type { DashboardMetrics } from "@/lib/dashboard/metrics"

const prev = process.env.NEXT_PUBLIC_TENANT
beforeEach(() => {
  process.env.NEXT_PUBLIC_TENANT = "es2"
})
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

const NOW = Date.parse("2026-12-03T17:00:00Z")

describe("1. one name per overlap group", () => {
  it("the report panel, the report table, the home dialog and the group page give each group the same name", () => {
    const report = buildPortfolioReport(es2SeedSubmissions, es2, NOW)
    const dialog = getKpiDrilldown({ level: "department" }, es2SeedSubmissions, es2).duplicates
    const clusters = clusterDuplicates(es2SeedSubmissions, es2)
    expect(clusters.length).toBeGreaterThan(1)
    const byId = new Map(es2SeedSubmissions.map((s) => [s.id, s]))
    for (const c of clusters) {
      const members = c.memberIds.map((id) => byId.get(id)!)
      const pageName = overlapGroupName(members, c.id) // the group page's name
      expect(report.summary.overlap.list.find((g) => g.id === c.id)?.title).toBe(pageName) // the report's overlap panel
      expect(dialog.find((d) => d.id === c.id)?.title).toBe(pageName) // the home dialog and the group table
      const leader = report.needsLeader.items.find((i) => i.id === c.id) // "Needs a leader's decision"
      if (leader) expect(leader.title).toBe(pageName)
    }
  })

  it("names the vendor past-performance group by its earliest idea, and the lead idea once one is set", () => {
    const clusters = clusterDuplicates(es2SeedSubmissions, es2)
    const byId = new Map(es2SeedSubmissions.map((s) => [s.id, s]))
    const vendor = clusters.find((c) => c.memberIds.includes("es2-bts-supplier-risk-scoring"))!
    const members = vendor.memberIds.map((id) => byId.get(id)!)
    const earliest = [...members].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id))[0]
    expect(overlapGroupName(members, vendor.id)).toBe(earliest.formData.useCaseTitle)

    const lead = members.find((m) => m.id !== earliest.id)!
    const decided = members.map((m) => ({
      ...m,
      formData: { ...m.formData, rationalization: { clusterId: vendor.id, decision: "consolidated", leadSubmissionId: lead.id, decidedBy: "x", decidedAt: "2026-12-01T00:00:00Z" } },
    })) as typeof members
    expect(getRationalization(decided[0])?.leadSubmissionId).toBe(lead.id)
    expect(overlapGroupName(decided, vendor.id)).toBe(lead.formData.useCaseTitle)
  })
})

describe("2. no raw code words on the record", () => {
  it("prints the setup's label for training_developer", () => {
    expect(optionLabel(es2, "training_developer")).toBe("Training Developer")
    expect(optionLabel(es2, "training_developer", ["targetAudiences"])).not.toMatch(/_/)
  })
  it("prints a value with no label with spaces and a capital", () => {
    expect(optionLabel(es2, "some_unlisted_value")).toBe("Some unlisted value")
    expect(humanizeOptionValue("gt_500")).toBe("Gt 500")
  })
})

describe("3. most common reason only when a reason repeats", () => {
  const copy = tenantCopy(es2)
  it("six high-risk ideas with six different reasons print the new line", () => {
    const line = riskTopReasonLine(copy, { high: 6, topReason: { text: "Scores people for promotion; a person must decide.", count: 1 } })
    expect(line).toBe("Each high-risk idea has its own reason. Open one to read it.")
  })
  it("two with the same reason print the old line", () => {
    const line = riskTopReasonLine(copy, { high: 6, topReason: { text: "Scores people for promotion; a person must decide.", count: 2 } })
    expect(line).toBe("Most common reason: Scores people for promotion; a person must decide. (2 of 6).")
  })
  it("prints nothing when no idea is high risk", () => {
    expect(riskTopReasonLine(copy, { high: 0, topReason: undefined })).toBeUndefined()
  })
})

describe("4. the decided record shows its risk (ES2 only)", () => {
  const decided = es2SeedSubmissions.find((s) => getStatus(s) === "approved")!
  it("ES2: level badge and the one-sentence reason the report shows", () => {
    const fact = decidedRiskFact(decided, es2)!
    const idea = buildPortfolioReport(es2SeedSubmissions, es2, NOW).ideas.find((i) => i.id === decided.id)!
    expect(fact.label).toBe("Risk")
    expect(fact.value).toBe(idea.risk)
    expect(fact.reason).toBe(idea.reason)
  })
  it("uspto, doc and dow have no Risk fact", () => {
    for (const t of [uspto, doc, dow]) expect(decidedRiskFact(decided, t)).toBeNull()
  })
})

describe("5. decided by names the decider's own office", () => {
  const users = [
    { email: "avery.lang@es2.demo", businessUnit: null },
    { email: "alan.brooks@es2.demo", businessUnit: "atr" },
  ]
  it("an admin with no office prints no office", () => {
    expect(deciderOfficeId({ signedOffByEmail: "avery.lang@es2.demo" }, users)).toBeUndefined()
  })
  it("a reviewer prints their own office, not the idea's", () => {
    expect(deciderOfficeId({ signedOffByEmail: "Alan.Brooks@es2.demo" }, users)).toBe("atr")
  })
  it("an unknown decider prints no office", () => {
    expect(deciderOfficeId({ signedOffByEmail: "nobody@es2.demo" }, users)).toBeUndefined()
  })
})

describe("6. owner list says who people are", () => {
  const maria = personFromUser({ name: "Maria Santos", email: "maria.santos@es2.demo", role: "reviewer", jobRole: "program_manager", businessUnit: "cerp" }, es2)
  const avery = personFromUser({ name: "Avery Lang", email: "avery.lang@es2.demo", role: "admin", jobRole: "contracting_officer", businessUnit: null }, es2)
  const alan = personFromUser({ name: "Alan Brooks", email: "alan.brooks@es2.demo", role: "reviewer", jobRole: "program_manager", businessUnit: "atr" }, es2)
  it("reads Name · Office", () => {
    expect(ownerOptionLabel(maria)).toBe("Maria Santos · Consolidated ERP (C-ERP)")
  })
  it("reads Name · Role when the person has no office", () => {
    expect(ownerOptionLabel(avery)).toBe(`Avery Lang · ${optionLabel(es2, "contracting_officer")}`)
    expect(ownerOptionLabel(avery)).not.toMatch(/_/)
  })
  it("sorts the idea's own office first", () => {
    expect(sortOwners([alan, avery, maria], "cerp").map((p) => p.name)).toEqual(["Maria Santos", "Alan Brooks", "Avery Lang"])
  })
})

describe("7. ES2 home words", () => {
  const metrics = (n: number, review: number) =>
    ({
      scope: { level: "department" },
      crossBureauDuplicates: { clusterCount: n, pendingCount: n },
      awaitingSignoff: { count: 0 },
      ombReportability: { review },
    }) as unknown as DashboardMetrics
  const titleOf = (tenant: typeof es2, id: string, n: number, review: number) =>
    buildActionItems(metrics(n, review), true, [], tenant).find((i) => i.id === id)

  it("ES2 headline", () => {
    expect(titleOf(es2, "duplicates", 3, 0)?.title).toBe("3 overlap groups need a decision: combine or keep separate")
    expect(titleOf(es2, "duplicates", 1, 0)?.title).toBe("1 overlap group needs a decision: combine or keep separate")
  })
  it("ES2 inventory row and its why column", () => {
    const row = titleOf(es2, "omb-review", 0, 37)
    expect(row?.title).toBe("37 ideas to check for the AI inventory")
    expect(row?.description).toBe("Decides whether each one is reported")
  })
  it("ES2 dialog footer, Decision Center card and status words", () => {
    expect(drilldownFooterHint("duplicates", es2)).toBe("Choosing either one on the group page clears it.")
    expect(tenantCopy(es2).homeDecisionCenterBoard).toBe("{cleared} cleared ideas, {toDecide} need a next step.")
    expect(tenantCopy(es2).homeDecisionCenterOpen).toBe("Open the board")
    expect(tenantCopy(es2).portfolioStatusRejected).toBe("Not approved")
  })
  it("the report table says Not approved for a rejected idea on ES2", () => {
    const rejected = buildPortfolioReport(es2SeedSubmissions, es2, NOW).ideas.filter((i) => i.statusKey === "rejected")
    expect(rejected.length).toBeGreaterThan(0)
    for (const i of rejected) expect(i.status).toBe("Not approved")
  })
  it("the shared defaults are unchanged for uspto, doc and dow", () => {
    for (const t of [uspto, doc, dow]) {
      const c = tenantCopy(t)
      expect(c.pendingGroupsOne).toBe("")
      expect(c.pendingGroupsMany).toBe("")
      expect(c.inventoryRowTitle).toBe("")
      expect(c.inventoryRowWhy).toBe("")
      expect(c.duplicatesFooterHint).toBe("")
      expect(c.homeDecisionCenterBoard).toBe("")
      expect(c.portfolioStatusRejected).toBe("")
      expect(drilldownFooterHint("duplicates", t)).toBe("Either choice on the cluster page clears the block.")
      expect(titleOf(t, "duplicates", 3, 0)?.title).toMatch(/^3 cross-.* duplicate clusters /)
    }
  })
})

describe("8. sample numbers to compare on", () => {
  it("every cleared and in-review ES2 sample idea has alignment, feasibility and cost", () => {
    const ideas = es2SeedSubmissions.filter((s) => ["approved", "in_review"].includes(getStatus(s)))
    expect(ideas.length).toBeGreaterThan(0)
    for (const s of ideas) {
      const fd = s.formData as unknown as Record<string, unknown>
      expect(String(fd.alignmentSummary ?? "").trim(), `${s.id} alignment`).not.toBe("")
      expect(String(fd.feasibilitySummary ?? "").trim(), `${s.id} feasibility`).not.toBe("")
      expect(String(fd.estimatedCost ?? ""), `${s.id} cost`).toMatch(/^\$[\d,]+$/)
    }
  })
})
