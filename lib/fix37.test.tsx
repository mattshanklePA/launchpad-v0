// FIX-37 (ES2): last wording. "in both" for two ideas, "idea" not "use case" on
// My work, plain words on the risk tile. Every string below is a tenant copy
// field: ES2 sets its own, the shared default keeps the old words, so uspto, doc
// and dow render exactly what they did before.

import { describe, it, expect, vi, afterEach } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

vi.mock("next/font/local", () => ({
  default: () => ({ variable: "", className: "", style: {} }),
}))
vi.mock("@/app/dashboard-actions", () => ({ sendDashboardActionNotification: vi.fn() }))

import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { uspto } from "@/lib/tenant/uspto"
import { tenantCopy } from "@/lib/tenant/copy"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { DashboardMetrics } from "@/lib/dashboard/metrics"
import { ClusterReasons } from "@/components/clusters/cluster-reasons"
import { buildKpiCards } from "@/components/dashboard/department-dashboard-data"
import { drilldownHeading, drilldownFooterHint } from "@/components/dashboard/kpi-card-data"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null
afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  container = root = null
})

function idea(id: string, bu: string): Submission {
  const fd = { ...initialFormData, problemDefinition: "Reports take weeks.", targetUserSummary: "Analyst", trainingDataDescription: "Payment records" }
  return { id, submittedAt: "2026-01-01T00:00:00.000Z", status: "submitted", businessUnit: bu, formData: fd as FormData }
}

function usersLine(members: Submission[]): string {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ClusterReasons members={members} tenant={es2} />))
  return container.querySelector('[data-overlap-reason="users"] p:last-child')!.textContent ?? ""
}

const metrics = {
  pipelineStatus: { total: 3 },
  readiness: { ready: 1, total: 3 },
  highImpact: { count: 0 },
  ombReportability: { reportable: 0, consolidated: 0, individual: 0, review: 0 },
  crossBureauDuplicates: { clusterCount: 0, pendingCount: 0 },
  awaitingSignoff: { count: 0 },
  rmfRollup: { on_track: 1, attention: 1, at_risk: 1, unknown: 0, total: 3 },
} as unknown as DashboardMetrics

const OTHERS = [uspto, doc, dow]

describe("FIX-37 line 1: Same users row", () => {
  it("ES2 two ideas: 'in both', never 'in all two'", () => {
    const line = usersLine([idea("a", "ita"), idea("b", "census")])
    expect(line).toBe("Analyst, in both")
    expect(line).not.toMatch(/in all/)
  })
  it("ES2 three ideas: still 'in all three'", () => {
    expect(usersLine([idea("a", "ita"), idea("b", "census"), idea("c", "bts")])).toBe("Analyst, in all three")
  })
  it("ES2 four ideas: 'in all four'", () => {
    expect(usersLine([idea("a", "ita"), idea("b", "census"), idea("c", "bts"), idea("d", "nist")])).toBe("Analyst, in all four")
  })
  it("the 'both' string is ES2-only; the default is empty and the other tenants never use overlapReasonAll", () => {
    expect(tenantCopy(es2).overlapReasonBoth).toBe("{text}, in both")
    for (const t of OTHERS) expect(tenantCopy(t).overlapReasonBoth).toBe("")
  })
})

describe("FIX-37 line 2: In pipeline tile", () => {
  it("ES2 says idea", () => {
    expect(buildKpiCards(metrics, false, false, es2).find((c) => c.id === "pipeline")?.subtitle).toBe("Every idea in this view")
  })
  it("uspto, doc and dow keep 'use case'", () => {
    for (const t of OTHERS) {
      expect(buildKpiCards(metrics, false, false, t).find((c) => c.id === "pipeline")?.subtitle).toBe("Every use case in this view")
    }
  })
})

describe("FIX-37 line 3: Risk review not done tile", () => {
  it("ES2 reads 'Risk answers still missing'", () => {
    const card = buildKpiCards(metrics, false, true, es2).find((c) => c.id === "rmf")
    expect(card?.subtitle).toBe("Risk answers still missing")
    expect(card?.subtitle).not.toMatch(/NIST|RMF/)
  })
  it("the count line is unchanged", () => {
    expect(tenantCopy(es2).kpiRmfMany).toBe("ideas still need a reviewer's risk answers")
    expect(tenantCopy(es2).kpiRmfOne).toBe("idea still needs a reviewer's risk answers")
  })
  it("uspto, doc and dow keep the NIST AI RMF line", () => {
    for (const t of OTHERS) {
      expect(buildKpiCards(metrics, false, true, t).find((c) => c.id === "rmf")?.subtitle).toBe("NIST AI RMF gap needs attention")
    }
  })
})

describe("FIX-37: other 'use case' wording on ES2 screens", () => {
  it("ES2 reads idea in the list heading, drill-down heading, sign-off hint and board column", () => {
    expect(tenantCopy(es2).listColIdea).toBe("Idea")
    expect(drilldownHeading([], es2)).toBe("0 ideas")
    expect(tenantCopy(es2).useCaseNoun).toBe("idea")
    expect(drilldownFooterHint("signoff", es2)).toBe("Approved ideas appear here until their office confirms.")
  })
  it("uspto, doc and dow are unchanged", () => {
    for (const t of OTHERS) {
      const c = tenantCopy(t)
      expect(c.listColIdea).toBe("Use case")
      expect(c.useCaseNoun).toBe("use case")
      expect(c.useCaseNounPlural).toBe("use cases")
      expect(drilldownHeading([], t)).toBe("0 use cases")
      expect(drilldownFooterHint("signoff", t)).toBe("Approved use cases appear here until their office confirms.")
    }
  })
})
