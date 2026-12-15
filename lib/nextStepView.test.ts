// IB-4: pure helpers behind the Next step panel.
import { describe, it, expect } from "vitest"
import { clearedLine, dayInStep, timelineOf, canChoose, canUpdate, canSuggest } from "@/lib/nextStepView"
import type { NextStep } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

const ME = { name: "Exec", email: "exec@x-gov.test" }
function idea(nextStep?: Partial<NextStep>): Submission {
  return {
    id: "i1",
    submittedAt: "2026-10-01T00:00:00.000Z",
    formData: {
      reviewStatus: "approved",
      bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" },
      ...(nextStep ? { nextStep: { track: "pilot", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: ME, decidedAt: "2026-11-05T15:00:00.000Z", updatedAt: "2026-11-05T15:00:00.000Z", suggested: null, history: [], ...nextStep } } : {}),
    } as any,
  }
}

describe("dayInStep", () => {
  it("counts the day the step began as day 1", () => {
    expect(dayInStep(idea({ decidedAt: "2026-11-05T15:00:00.000Z" }), "2026-11-05T20:00:00.000Z")).toBe(1)
    expect(dayInStep(idea({ decidedAt: "2026-11-05T15:00:00.000Z" }), "2026-11-08T20:00:00.000Z")).toBe(4)
  })
  it("counts from the day it was cleared when nothing is chosen yet", () => {
    expect(dayInStep(idea(), "2026-11-03T15:00:00.000Z")).toBe(3)
  })
  it("is null for an idea that is not approved", () => {
    const s = idea(); (s.formData as any).reviewStatus = "in_review"
    expect(dayInStep(s, "2026-11-03T15:00:00.000Z")).toBeNull()
  })
})

describe("timelineOf", () => {
  it("is Submitted, Cleared, with nothing after it when to decide", () => {
    expect(timelineOf(idea()).map((e) => [e.key, e.state])).toEqual([["submitted", "past"], ["cleared", "current"]])
  })
  it("adds each track from history and marks the last current; a Find track has no sibling after it", () => {
    const h = (from: any, to: any, reason = "") => ({ at: "2026-11-05T15:00:00.000Z", by: ME, from, to, reason })
    const s = idea({ track: "vendor_demos", history: [h(null, "market_research"), h("market_research", "vendor_demos"), h("vendor_demos", "vendor_demos")] })
    expect(timelineOf(s).map((e) => [e.key, e.state])).toEqual([
      ["submitted", "past"], ["cleared", "past"], ["market_research", "past"], ["vendor_demos", "current"],
    ])
  })
  it("ignores suggestions and has no next after a parked or fielded track", () => {
    const s = idea({ track: "fielded", history: [{ at: "x", by: ME, from: null, to: "buy", reason: "Suggested" }, { at: "x", by: ME, from: null, to: "fielded", reason: "" }] })
    expect(timelineOf(s).map((e) => e.key)).toEqual(["submitted", "cleared", "fielded"])
  })
})

describe("who sees which button", () => {
  const owner = "own@x-gov.test"
  const withOwner = idea({ owner: { name: "Own", email: owner } })
  it("only an admin can choose", () => {
    expect(canChoose("admin")).toBe(true)
    for (const r of ["reviewer", "submitter"]) expect(canChoose(r)).toBe(false)
  })
  it("the owner and admins can update, once a step is chosen", () => {
    expect(canUpdate(withOwner, { role: "submitter", email: "OWN@x-gov.test" })).toBe(true)
    expect(canUpdate(withOwner, { role: "admin", email: "a@x-gov.test" })).toBe(true)
    expect(canUpdate(withOwner, { role: "reviewer", email: "r@x-gov.test" })).toBe(false)
    expect(canUpdate(idea(), { role: "admin", email: "a@x-gov.test" })).toBe(false)
  })
  it("reviewers suggest only on a to decide idea", () => {
    expect(canSuggest(idea(), "reviewer")).toBe(true)
    expect(canSuggest(withOwner, "reviewer")).toBe(false)
    expect(canSuggest(idea(), "submitter")).toBe(false)
    expect(canSuggest(idea(), "admin")).toBe(false)
  })
})

describe("clearedLine (FIX-15)", () => {
  const on = { investmentBoard: true, approved: true, track: "to_decide" as const }
  it("shows for a reviewer, with the board link", () => {
    expect(clearedLine({ ...on, role: "reviewer" })).toEqual({ show: true, link: true })
  })
  it("shows for an admin, with the board link", () => {
    expect(clearedLine({ ...on, role: "admin" })).toEqual({ show: true, link: true })
  })
  it("does not show for a submitter", () => {
    expect(clearedLine({ ...on, role: "submitter" }).show).toBe(false)
  })
  it("does not show when the setting is off or missing", () => {
    expect(clearedLine({ ...on, investmentBoard: false, role: "admin" }).show).toBe(false)
    expect(clearedLine({ ...on, investmentBoard: undefined, role: "admin" }).show).toBe(false)
  })
  it("does not show when the idea is not approved", () => {
    expect(clearedLine({ ...on, approved: false, role: "admin" }).show).toBe(false)
  })
  it("does not show once a next step is chosen", () => {
    expect(clearedLine({ ...on, track: "pilot", role: "admin" }).show).toBe(false)
    expect(clearedLine({ ...on, track: null, role: "admin" }).show).toBe(false)
  })
})
