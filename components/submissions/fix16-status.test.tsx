// FIX-16: one word for an idea's status. "Cleared" is the status, "Approved" is the reviewer's decision.
import { describe, it, expect } from "vitest"
import { render } from "@/components/cockpit/test-utils"
import { StatusTag } from "@/components/submissions/record-cockpit"
import { scopedSubmissionRow } from "@/components/dashboard/command-center-data"
import { mapSubmissionToApprovalRow } from "@/lib/approvalReport"
import { buildPortfolioReport } from "@/lib/portfolioReport"
import { buildPortfolioReportCsv } from "@/lib/portfolioReportCsv"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import type { Submission } from "@/lib/submissions"

const approved: Submission = { id: "a1", submittedAt: "2026-08-18T12:00:00.000Z", status: "approved", formData: { useCaseTitle: "T", submitterName: "S" } as any }
const OTHERS = [uspto, doc, dow]
const NOW = Date.parse("2026-12-10T17:00:00Z")

describe("FIX-16 status word on the record chip", () => {
  it("reads Cleared on ES2", () => {
    expect(render(<StatusTag status="approved" tenant={es2} />).textContent).toBe("Cleared")
  })
  it.each(OTHERS.map((t) => [t.id, t] as const))("reads Approved on %s", (_id, t) => {
    expect(render(<StatusTag status="approved" tenant={t} />).textContent).toBe("Approved")
  })
})

describe("FIX-16 status word in the home list", () => {
  it("reads Cleared on ES2", () => {
    expect(scopedSubmissionRow(approved, undefined, es2).statusLabel).toBe("Cleared")
  })
  it.each(OTHERS.map((t) => [t.id, t] as const))("reads Approved on %s", (_id, t) => {
    expect(scopedSubmissionRow(approved, undefined, t).statusLabel).toBe("Approved")
  })
})

describe("FIX-16 status word in the approval export", () => {
  it("reads Cleared on ES2 and Approved elsewhere", () => {
    expect(mapSubmissionToApprovalRow(approved, es2)[2]).toBe("Cleared")
    for (const t of OTHERS) expect(mapSubmissionToApprovalRow(approved, t)[2]).toBe("Approved")
  })
})

describe("FIX-16 portfolio CSV", () => {
  it("ES2: status column says Cleared; the decision figure keeps Approved", () => {
    const r = buildPortfolioReport(es2SeedSubmissions, es2, NOW)
    const csv = buildPortfolioReportCsv(r, { now: NOW, tenant: es2 })
    const idx = csv.split("\n").findIndex((l) => l === "Every idea")
    const header = csv.split("\n")[idx + 1]
    expect(header).toContain("Status")
    const body = csv.split("\n").slice(idx + 2)
    expect(body.some((l) => l.includes(",Cleared,"))).toBe(true)
    expect(body.some((l) => l.includes(",Approved,"))).toBe(false)
    expect(csv).toContain("Approved")
  })
  it("doc: status column still says Approved", () => {
    const docApproved = { ...approved, formData: { ...(approved.formData as object), reviewStatus: "approved", bureauSignoff: { signedOffAt: "2026-09-01T00:00:00.000Z" } } as any }
    const r = buildPortfolioReport([docApproved], doc, NOW)
    const csv = buildPortfolioReportCsv(r, { now: NOW, tenant: doc })
    expect(csv.split("\n").some((l) => l.includes(",Approved,"))).toBe(true)
    expect(csv).not.toContain("Cleared")
  })
})
