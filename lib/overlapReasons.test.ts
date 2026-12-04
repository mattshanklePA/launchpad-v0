// MOCK-4: the three plain lines under "Why these look like the same effort".
// Built from each idea's own words (problem, who uses it, data), never the score.

import { describe, it, expect } from "vitest"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import { getTenant } from "@/lib/tenant"
import { overlapReasons, shortPhrase } from "./overlapReasons"

process.env.NEXT_PUBLIC_TENANT = "es2"
const tenant = getTenant()

function idea(id: string, bu: string, fd: Partial<FormData>): Submission {
  return { id, submittedAt: "2026-01-01T00:00:00.000Z", status: "submitted", businessUnit: bu, formData: { ...initialFormData, ...fd } as FormData }
}

describe("shortPhrase", () => {
  it("takes the first sentence without its full stop", () => {
    expect(shortPhrase("Reports take weeks to pull together. More text.")).toBe("Reports take weeks to pull together")
  })
  it("cuts a long phrase at a word and adds an ellipsis", () => {
    const out = shortPhrase("word ".repeat(40).trim())
    expect(out.length).toBeLessThanOrEqual(81)
    expect(out.endsWith("…")).toBe(true)
  })
  it("is empty for empty text", () => {
    expect(shortPhrase("  ")).toBe("")
  })
})

describe("overlapReasons", () => {
  const a = idea("a", "ita", { problemDefinition: "Reports take weeks.", targetUserSummary: "Contracting officers", trainingDataDescription: "Past-performance records" })
  const b = idea("b", "census", { coreProblem: "Past performance is assembled by hand.", targetUserSummary: "Contracting officers", trainingDataDescription: "Past-performance records" })

  it("returns problem, users, data in that order", () => {
    expect(overlapReasons([a, b], tenant).map((r) => r.key)).toEqual(["problem", "users", "data"])
  })
  it("quotes each idea's own phrase when the ideas word it differently", () => {
    const problem = overlapReasons([a, b], tenant)[0]
    expect(problem.same).toBe(false)
    expect(problem.quotes.map((q) => q.text)).toEqual(["Reports take weeks", "Past performance is assembled by hand"])
  })
  it("collapses to one phrase when every idea says the same", () => {
    const [, users, data] = overlapReasons([a, b], tenant)
    expect(users.same).toBe(true)
    expect(users.quotes).toHaveLength(1)
    expect(users.quotes[0].text).toBe("Contracting officers")
    expect(data.same).toBe(true)
  })
  it("never carries a percentage or a shared-word list", () => {
    expect(JSON.stringify(overlapReasons([a, b], tenant))).not.toMatch(/%|Shared terms/)
  })
  it("skips an idea that wrote nothing for a line, and is empty when none did", () => {
    const c = idea("c", "nist", {})
    const [problem, users] = overlapReasons([a, c], tenant)
    expect(problem.quotes).toHaveLength(1)
    expect(overlapReasons([c, idea("d", "ita", {})], tenant)[1].quotes).toEqual([])
    expect(users.quotes[0].text).toBe("Contracting officers")
  })
})
