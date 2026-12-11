import { describe, it, expect } from "vitest"
import { demoSeedSubmissions, demoSeedEmails } from "@/lib/seedSubmissionsDemo"
import { demo } from "@/lib/tenant/demo"
import { clusterDuplicates } from "@/lib/rationalization"
import { decidedRiskFact } from "@/lib/portfolioReport"
import { getStatus, getBusinessUnit } from "@/lib/reviewWorkflow"
import { getBureauSignoff } from "@/lib/bureauSignoff"
import type { Submission } from "@/lib/submissions"

// U3-1 (#493): the demo site's sample ideas, loaded by Reset Demo Data.

const S: Submission[] = demoSeedSubmissions
const fd = (s: Submission) => s.formData as unknown as Record<string, unknown>
const DECIDED = ["approved", "rejected"]

const GROUPS = [
  ["demo-hc-letter-summaries", "demo-mission-letter-summaries", "demo-ocfo-letter-summaries"],
  ["demo-cx-contact-center-assistant", "demo-ocio-help-desk-assistant"],
  ["demo-acq-records-redaction", "demo-cx-records-redaction"],
]

describe("demoSeedSubmissions", () => {
  it("has 40 ideas with unique ids", () => {
    expect(S).toHaveLength(40)
    expect(new Set(S.map((s) => s.id)).size).toBe(40)
  })

  it("gives every component in demo.ts at least four ideas", () => {
    const components = demo.unit.options.map((o) => o.value).filter((v) => v !== "other")
    expect(components).toHaveLength(6)
    for (const c of components) expect(S.filter((s) => getBusinessUnit(s) === c).length, c).toBeGreaterThanOrEqual(4)
  })

  it("finds exactly three overlap groups, with the planned members", () => {
    const found = clusterDuplicates(S, demo).map((c) => c.memberIds)
    expect(found).toEqual(expect.arrayContaining(GROUPS))
    expect(found).toHaveLength(3)
    expect(clusterDuplicates(S, demo).map((c) => c.bureaus.length)).toEqual(expect.arrayContaining([3, 2, 2]))
  })

  it("spreads statuses across the pipeline, decided both ways", () => {
    const statuses = new Set(S.map(getStatus))
    for (const st of ["submitted", "in_review", "approved", "rejected"]) expect(statuses.has(st as never), st).toBe(true)
  })

  it("no idea is decided by the person who sent it", () => {
    const decided = S.filter((s) => DECIDED.includes(getStatus(s)))
    expect(decided.length).toBeGreaterThan(10)
    for (const s of decided) {
      const sign = getBureauSignoff(s)!
      expect(sign.signedOffByEmail, s.id).toBeTruthy()
      expect(sign.signedOffByEmail.toLowerCase(), s.id).not.toBe(String(fd(s).submitterEmail).toLowerCase())
    }
  })

  it("every decided idea has who, when (after it was sent) and a written reason", () => {
    for (const s of S.filter((x) => DECIDED.includes(getStatus(x)))) {
      const sign = getBureauSignoff(s)!
      expect(sign.signedOffByName, s.id).toBeTruthy()
      expect(new Date(sign.signedOffAt).getTime(), s.id).toBeGreaterThan(new Date(s.submittedAt).getTime())
      const comments = fd(s).comments as { body: string }[]
      expect(comments[0].body.trim().length, s.id).toBeGreaterThan(20)
    }
  })

  it("no decided or reviewed idea lacks a risk level and a reason", () => {
    for (const s of S.filter((x) => getStatus(x) !== "submitted")) {
      const fact = decidedRiskFact(s, demo)!
      expect(["Low", "Medium", "High"], s.id).toContain(fact.value)
      expect(fact.reason, s.id).not.toMatch(/Not assessed yet/)
      expect(String(fd(s).riskPlainReason ?? "").trim(), s.id).not.toBe("")
    }
  })

  it("works every date out from the time of the reset", () => {
    const now = Date.now()
    for (const s of S) {
      expect(now - new Date(s.submittedAt).getTime(), s.id).toBeLessThan(1000 * 60 * 60 * 24 * 120)
      expect(new Date(s.submittedAt).getTime(), s.id).toBeLessThanOrEqual(now)
    }
  })

  it("marks about six ideas high impact", () => {
    const n = S.filter((s) => fd(s).highImpact === "high_impact").length
    expect(n).toBeGreaterThanOrEqual(5)
    expect(n).toBeLessThanOrEqual(7)
  })

  it("keeps every email at agency.example and exports the list", () => {
    const seen = new Set<string>()
    for (const s of S) {
      seen.add(String(fd(s).submitterEmail))
      const sign = getBureauSignoff(s)
      if (sign) seen.add(sign.signedOffByEmail)
    }
    for (const e of seen) expect(e).toMatch(/^[a-z.]+@agency\.example$/)
    expect([...demoSeedEmails].sort()).toEqual([...seen].sort())
    for (const e of ["dana.whitfield", "alan.brooks", "jordan.pierce", "avery.lang"]) expect(demoSeedEmails).toContain(`${e}@agency.example`)
  })
})
