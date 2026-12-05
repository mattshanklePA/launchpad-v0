import { describe, it, expect } from "vitest"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { NextStep, TrackId } from "@/lib/nextSteps"
import { boardCounts } from "@/lib/nextSteps"
import {
  filterBoard, groupByPhase, trackCounts, needsAttention, officeRows, officeTotals,
  officeCsv, estimatedCost, NOT_GIVEN,
} from "@/lib/investmentBoard"

const NOW = "2026-12-02T15:00:00.000Z"
const P = { name: "Pat", email: "pat@example.test" }

function idea(id: string, track: TrackId | null, o: { office?: string; risk?: Partial<FormData>; ns?: Partial<NextStep>; fd?: Record<string, unknown> } = {}): Submission {
  const nextStep: NextStep | undefined = track
    ? {
        track, owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
        decidedBy: P, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z",
        suggested: null, history: [{ at: "2026-11-20T15:00:00.000Z", by: P, from: null, to: track, reason: "" }],
        ...o.ns,
      }
    : undefined
  return {
    id, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved",
    statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { ...initialFormData, useCaseTitle: id, submitterOffice: o.office ?? "atr", ...o.risk, ...(nextStep ? { nextStep } : {}), ...o.fd } as unknown as FormData,
  } as Submission
}

const ideas = [
  idea("a", null),
  idea("b", "market_research", { office: "hrfm" }),
  idea("c", "buy", { ns: { blocked: { reason: "Waiting on funds", at: NOW } } }),
  idea("d", "pilot", { office: "hrfm", ns: { milestone: { text: "Kickoff", due: "2026-11-01" } } }),
  idea("e", "fielded"),
  idea("f", "on_hold", { ns: { revisitOn: "2027-01-01", reason: "Later" } }),
  idea("g", "stopped", { ns: { reason: "No" } }),
]

describe("groupByPhase", () => {
  it("keeps catalog order under DECIDE, FIND, GET, PROVE AND FIELD, with counts", () => {
    const g = groupByPhase(ideas, NOW)
    expect(g.phases.map((p) => p.heading)).toEqual(["DECIDE", "FIND", "GET", "PROVE AND FIELD"])
    expect(g.phases.map((p) => p.columns.map((c) => c.track.id))).toEqual([
      ["to_decide"], ["use_what_we_have", "market_research", "vendor_demos"], ["build_in_house", "buy"], ["pilot", "fielded"],
    ])
    expect(g.phases[0].count).toBe(1)
    expect(g.phases[1].count).toBe(1)
    expect(g.parked.map((c) => [c.track.id, c.count])).toEqual([["on_hold", 1], ["stopped", 1]])
  })
})

describe("filterBoard", () => {
  it("filters by office, risk and health", () => {
    expect(filterBoard(ideas, {}, NOW).length).toBe(7)
    expect(filterBoard(ideas, { office: "hrfm" }, NOW).map((s) => s.id)).toEqual(["b", "d"])
    expect(filterBoard(ideas, { health: "blocked" }, NOW).map((s) => s.id)).toEqual(["c"])
    expect(filterBoard(ideas, { health: "at_risk" }, NOW).map((s) => s.id)).toEqual(["d"])
    expect(filterBoard(ideas, { risk: "high" }, NOW)).toEqual([])
  })
  it("filters by track", () => {
    expect(filterBoard(ideas, { track: "buy" }, NOW).map((s) => s.id)).toEqual(["c"])
  })
})

describe("trackCounts", () => {
  it("counts every track in catalog order", () => {
    const t = trackCounts(ideas)
    expect(t.map((x) => x.track.id)[0]).toBe("to_decide")
    expect(t.reduce((n, x) => n + x.count, 0)).toBe(7)
  })
})

describe("needsAttention", () => {
  it("lists blocked, at risk, then the oldest waiting, each with why", () => {
    const a = needsAttention(ideas, NOW)
    expect(a.map((x) => [x.idea.id, x.kind])).toEqual([["c", "blocked"], ["d", "at_risk"], ["a", "waiting"]])
    expect(a[0].why).toBe("Waiting on funds")
    expect(a[1].why).toContain("Kickoff")
  })
})

describe("officeRows", () => {
  it("adds up to the board", () => {
    const rows = officeRows(ideas, NOW)
    const tot = officeTotals(rows)
    const c = boardCounts(ideas, NOW)
    expect(tot.toDecide).toBe(c.waiting)
    expect(tot.atRisk).toBe(c.atRiskOrBlocked)
    expect(tot.fielded).toBe(c.fielded)
    expect(tot.toDecide + tot.find + tot.get + tot.pilot + tot.fielded + tot.parked).toBe(ideas.length)
    const hrfm = rows.find((r) => r.office === "hrfm")!
    expect(hrfm.find).toBe(1)
    expect(hrfm.pilot).toBe(1)
    expect(hrfm.atRisk).toBe(1)
  })
})

describe("officeCsv", () => {
  it("has a header, a row per office and a total row", () => {
    const csv = officeCsv(officeRows(ideas, NOW), (o) => o.toUpperCase())
    const lines = csv.split("\n")
    expect(lines[0]).toBe("Office,To decide,Find,Get,Pilot,Fielded,At risk,Median days in step")
    expect(lines.length).toBe(1 + 2 + 1)
    expect(lines[lines.length - 1].startsWith("Total,1,")).toBe(true)
    expect(lines.some((l) => l.startsWith("HRFM,"))).toBe(true)
  })
})

describe("estimatedCost", () => {
  it("is the idea's own cost field, else Not given", () => {
    expect(estimatedCost(idea("x", null, { fd: { estimatedCost: "About $40,000" } }))).toBe("About $40,000")
    expect(estimatedCost(idea("y", null))).toBe(NOT_GIVEN)
    expect(NOT_GIVEN).toBe("Not given")
  })
})

// ---- IB-6: ways in ---------------------------------------------------------------
import { clearedByNextStep, waitingSummary, isCombinedAway, boardIdeas, myWorkLine, BOARD_HREF_TO_DECIDE, boardHrefFor, boardFiltersFromQuery } from "@/lib/investmentBoard"

const T = {
  msWaiting: "Waiting for a leader to choose the next step.",
  msLine: "Your idea is in {track}. Owner: {owner}. Next: {milestone} by {date}.",
  msLineNoMilestone: "Your idea is in {track}. Owner: {owner}. No next milestone is set.",
  msNoOwner: "not named yet",
}

describe("IB-6 clearedByNextStep", () => {
  it("counts the five groups and matches boardCounts for at risk or blocked", () => {
    const c = clearedByNextStep(ideas, NOW)
    expect(c).toEqual({ toDecide: 1, find: 1, get: 1, pilot: 1, fielded: 1, atRiskOrBlocked: boardCounts(ideas, NOW).atRiskOrBlocked })
    expect(c.atRiskOrBlocked).toBe(2)
  })
})

describe("IB-6 waitingSummary", () => {
  it("is zero when nothing waits", () => {
    expect(waitingSummary([idea("x", "buy")], NOW)).toEqual({ count: 0, oldestDays: null })
  })
  it("counts to-decide ideas and the oldest wait in days", () => {
    const old = idea("o", null); (old.formData as any).bureauSignoff = { signedOffAt: "2026-11-20T15:00:00.000Z" }
    const s = waitingSummary([idea("a", null), old], NOW)
    expect(s.count).toBe(2)
    expect(s.oldestDays).toBeGreaterThanOrEqual(1)
  })
})

describe("IB-6 combine into lead", () => {
  const lead = idea("lead", null)
  const other = idea("other", null)
  ;(lead.formData as any).rationalization = { clusterId: "c", decision: "consolidated", leadSubmissionId: "lead", decidedBy: "x", decidedAt: NOW }
  ;(other.formData as any).rationalization = { clusterId: "c", decision: "consolidated", leadSubmissionId: "lead", decidedBy: "x", decidedAt: NOW }
  const sep = idea("sep", null); (sep.formData as any).rationalization = { clusterId: "d", decision: "keep_separate", decidedBy: "x", decidedAt: NOW }
  it("shows only the lead", () => {
    expect(isCombinedAway(other)).toBe(true)
    expect(isCombinedAway(lead)).toBe(false)
    expect(isCombinedAway(sep)).toBe(false)
    expect(boardIdeas([lead, other, sep]).map((s) => s.id)).toEqual(["lead", "sep"])
  })
})

describe("IB-6 myWorkLine", () => {
  it("is null for an idea that is not cleared", () => {
    const s = idea("n", null); (s as any).status = "in_review"; (s.formData as any).reviewStatus = "in_review"
    expect(myWorkLine(s, T)).toBeNull()
  })
  it("waits for a leader when no next step is chosen", () => {
    expect(myWorkLine(idea("w", null), T)).toBe(T.msWaiting)
  })
  it("names track, owner, milestone and date", () => {
    const s = idea("p", "pilot", { ns: { owner: { name: "Sam", email: "s@x.test" }, milestone: { text: "Kickoff", due: "2027-01-15" } } })
    expect(myWorkLine(s, T)).toMatch(/^Your idea is in Pilot\. Owner: Sam\. Next: Kickoff by .*2027\.$/)
  })
  it("says so when owner or milestone is missing", () => {
    expect(myWorkLine(idea("q", "buy"), T)).toBe("Your idea is in Buy. Owner: not named yet. No next milestone is set.")
  })
})

describe("IB-6 board links", () => {
  it("opens the board filtered", () => {
    expect(BOARD_HREF_TO_DECIDE).toBe("/decisions?track=to_decide")
    expect(boardHrefFor("pilot")).toBe("/decisions?track=pilot")
    expect(boardHrefFor("find")).toBe("/decisions?group=find")
    expect(boardHrefFor("get")).toBe("/decisions?group=get")
  })
})

describe("IB-6 query filters", () => {
  it("reads track and group, ignores anything else", () => {
    expect(boardFiltersFromQuery(new URLSearchParams("track=pilot"))).toEqual({ track: "pilot" })
    expect(boardFiltersFromQuery(new URLSearchParams("group=find"))).toEqual({ group: "find" })
    expect(boardFiltersFromQuery(new URLSearchParams("track=nope&group=x"))).toEqual({})
  })
  it("filters a group to its tracks", () => {
    expect(filterBoard(ideas, { group: "find" }, NOW).map((s) => s.id)).toEqual(["b"])
    expect(filterBoard(ideas, { group: "get" }, NOW).map((s) => s.id)).toEqual(["c"])
  })
})
