import { describe, it, expect } from "vitest"
import { buildReportResponse } from "@/lib/portfolioReportApi"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { SessionClaims } from "@/lib/session/token"
import type { Submission } from "@/lib/submissions"

// MOCK-5: the "Since 1 Sep / Last 90 days" switch. ES2 only.
const NOW = Date.parse("2026-12-10T17:00:00Z")
const admin = { userId: "u", email: "a@es2.demo", name: "A", role: "admin", businessUnit: null, office: null, iat: 0, exp: 0 } as SessionClaims
const at = (iso: string, i: number): Submission => ({ ...es2SeedSubmissions[i], id: `p-${i}`, submittedAt: iso })
const rows = [at("2026-08-20T12:00:00Z", 0), at("2026-09-05T12:00:00Z", 1), at("2026-11-20T12:00:00Z", 2)]
const ids = (period?: string | null, tenant = es2) => {
  const r = buildReportResponse(rows, admin, tenant, null, NOW, period)
  if (r.status !== 200) throw new Error("no report")
  return { ids: r.body.report.ideas.map((i) => i.id).sort(), period: r.body.period, total: r.body.totalIdeas }
}

describe("report period (ES2)", () => {
  it("defaults to since 1 Sep: the idea sent in August is left out", () => {
    expect(ids()).toMatchObject({ ids: ["p-1", "p-2"], period: "since", total: 2 })
  })
  it("last90 keeps ideas from the last 90 days only", () => {
    expect(ids("last90")).toMatchObject({ ids: ["p-2"], period: "last90", total: 1 })
  })
  it("an unknown period reads as the default", () => {
    expect(ids("nonsense").ids).toEqual(["p-1", "p-2"])
  })
  it("the start moves back a year before 1 Sep", () => {
    const early = [at("2025-08-20T12:00:00Z", 0), at("2025-10-01T12:00:00Z", 1)]
    const r = buildReportResponse(early, admin, es2, null, Date.parse("2026-03-01T12:00:00Z"), null)
    if (r.status !== 200) throw new Error("no report")
    expect(r.body.report.ideas.map((i) => i.id)).toEqual(["p-1"])
  })
  it("doc keeps every idea whatever the period", () => {
    const r = buildReportResponse(rows, admin, { ...doc, features: { ...doc.features, portfolioReport: true } }, null, NOW, "last90")
    if (r.status !== 200) throw new Error("no report")
    expect(r.body.report.ideas).toHaveLength(3)
    expect(r.body.period).toBeUndefined()
  })
})
