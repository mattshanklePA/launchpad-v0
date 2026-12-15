import { describe, it, expect } from "vitest"
import {
  NEXT_STEP_TRACKS,
  applyNextStepChange,
  boardColumns,
  boardCounts,
  health,
  helpFor,
  trackOf,
  type NextStep,
} from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

const NOW = "2026-12-02T15:00:00.000Z" // 10:00 in New York
const ME = { name: "Exec", email: "exec@x-gov.test" }

function idea(status: string, nextStep?: Partial<NextStep>, extra: Record<string, unknown> = {}): Submission {
  return {
    id: "i1",
    submittedAt: "2026-10-01T00:00:00.000Z",
    formData: {
      reviewStatus: status,
      bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" },
      ...(nextStep ? { nextStep: step(nextStep) } : {}),
      ...extra,
    } as any,
  }
}
function step(p: Partial<NextStep> = {}): NextStep {
  return {
    track: "pilot",
    owner: { name: "Own", email: "own@x-gov.test" },
    milestone: null,
    revisitOn: null,
    reason: "",
    stepsDone: [],
    blocked: null,
    decidedBy: ME,
    decidedAt: "2026-11-05T15:00:00.000Z",
    updatedAt: "2026-11-30T15:00:00.000Z",
    suggested: null,
    history: [],
    ...p,
  }
}

describe("catalog", () => {
  it("is in board order with the right phases", () => {
    expect(NEXT_STEP_TRACKS.map((t) => [t.id, t.phase])).toEqual([
      ["to_decide", "decide"],
      ["use_what_we_have", "find"],
      ["market_research", "find"],
      ["vendor_demos", "find"],
      ["build_in_house", "get"],
      ["buy", "get"],
      ["pilot", "prove"],
      ["fielded", "prove"],
      ["on_hold", "parked"],
      ["stopped", "parked"],
    ])
  })
  it("has the exact labels and steps", () => {
    const by = Object.fromEntries(NEXT_STEP_TRACKS.map((t) => [t.id, t]))
    expect(by.to_decide.label).toBe("To decide")
    expect(by.use_what_we_have.label).toBe("Use what we have")
    expect(by.market_research.label).toBe("Market research")
    expect(by.vendor_demos.label).toBe("Vendor demos")
    expect(by.build_in_house.label).toBe("Build in-house")
    expect(by.buy.label).toBe("Buy")
    expect(by.pilot.label).toBe("Pilot")
    expect(by.fielded.label).toBe("Fielded")
    expect(by.on_hold.label).toBe("On hold")
    expect(by.stopped.label).toBe("Stopped")
    expect(by.market_research.steps.map((s) => s.label)).toEqual([
      "Write the need in plain words",
      "Look: request for information, sources sought, marketplaces",
      "Write the market research summary",
    ])
    expect(by.pilot.steps.map((s) => s.label)).toEqual([
      "Set success measures and an end date",
      "Run it",
      "Decide: scale, change or stop",
    ])
    expect(by.to_decide.steps).toEqual([])
    expect(by.on_hold.steps).toEqual([])
    expect(by.stopped.steps).toEqual([])
    for (const t of NEXT_STEP_TRACKS) expect(t.help.length).toBeGreaterThan(0)
  })
  it("a tenant may override help per track", () => {
    expect(helpFor("buy", { buy: "Mine" })).toBe("Mine")
    expect(helpFor("buy", undefined)).toBe(NEXT_STEP_TRACKS.find((t) => t.id === "buy")!.help)
  })
})

describe("trackOf", () => {
  it("approved with no next step is to_decide", () => expect(trackOf(idea("approved"))).toBe("to_decide"))
  it("approved with a next step is its track", () => expect(trackOf(idea("approved", { track: "buy" }))).toBe("buy"))
  it("not approved is null", () => {
    for (const s of ["draft", "submitted", "in_review", "needs_info", "rejected"]) expect(trackOf(idea(s, { track: "buy" }))).toBeNull()
  })
})

describe("health", () => {
  it("to_decide needs a call", () => expect(health(idea("approved"), NOW)).toBe("needs_call"))
  it("not approved is null", () => expect(health(idea("submitted"), NOW)).toBeNull())
  it("blocked beats at risk", () => {
    const s = idea("approved", { blocked: { reason: "x", at: NOW }, milestone: { text: "m", due: "2026-01-01" } })
    expect(health(s, NOW)).toBe("blocked")
  })
  it("milestone due before today in New York is at risk", () => {
    expect(health(idea("approved", { milestone: { text: "m", due: "2026-12-01" } }), NOW)).toBe("at_risk")
  })
  it("milestone due today is on track", () => {
    expect(health(idea("approved", { milestone: { text: "m", due: "2026-12-02" } }), NOW)).toBe("on_track")
  })
  it("New York day boundary: 02:00Z on 3 Dec is still 2 Dec in New York", () => {
    const late = "2026-12-03T02:00:00.000Z"
    expect(health(idea("approved", { milestone: { text: "m", due: "2026-12-02" }, updatedAt: late }), late)).toBe("on_track")
    // 06:00Z on 3 Dec is 01:00 on 3 Dec in New York, so 2 Dec is now past
    const next = "2026-12-03T06:00:00.000Z"
    expect(health(idea("approved", { milestone: { text: "m", due: "2026-12-02" }, updatedAt: next }), next)).toBe("at_risk")
  })
  it("no update for more than 30 days is at risk; exactly 30 is not", () => {
    expect(health(idea("approved", { updatedAt: "2026-11-01T15:00:00.000Z" }), NOW)).toBe("at_risk")
    expect(health(idea("approved", { updatedAt: "2026-11-02T15:00:00.000Z" }), NOW)).toBe("on_track")
  })
  it("every step done is done", () => {
    const s = idea("approved", { track: "pilot", stepsDone: ["measures", "run", "decide"] })
    expect(NEXT_STEP_TRACKS.find((t) => t.id === "pilot")!.steps.map((x) => x.key)).toEqual(["measures", "run", "decide"])
    expect(health(s, NOW)).toBe("done")
  })
  it("some steps done is on track", () => {
    expect(health(idea("approved", { track: "pilot", stepsDone: ["measures"] }), NOW)).toBe("on_track")
  })
  it("on hold and stopped are parked, even when old", () => {
    expect(health(idea("approved", { track: "on_hold", updatedAt: "2020-01-01T00:00:00.000Z" }), NOW)).toBe("parked")
    expect(health(idea("approved", { track: "stopped" }), NOW)).toBe("parked")
  })
  it("fielded is done, even when old", () => {
    expect(health(idea("approved", { track: "fielded", updatedAt: "2020-01-01T00:00:00.000Z" }), NOW)).toBe("done")
  })
})

describe("board", () => {
  const ideas = [
    idea("approved"),
    { ...idea("approved", { track: "buy", decidedAt: "2026-11-03T15:00:00.000Z", history: [{ at: "2026-11-03T15:00:00.000Z", by: ME, from: null, to: "buy", reason: "" }] }), id: "i2" },
    { ...idea("approved", { track: "fielded", history: [{ at: "2026-11-11T15:00:00.000Z", by: ME, from: null, to: "fielded", reason: "" }] }), id: "i3" },
    { ...idea("approved", { track: "pilot", blocked: { reason: "x", at: NOW } }), id: "i4" },
    { ...idea("submitted"), id: "i5" },
  ]
  it("groups approved ideas by track in catalog order with counts", () => {
    const cols = boardColumns(ideas, NOW)
    expect(cols.map((c) => c.track.id)).toEqual(NEXT_STEP_TRACKS.map((t) => t.id))
    expect(Object.fromEntries(cols.map((c) => [c.track.id, c.count]))).toMatchObject({ to_decide: 1, buy: 1, pilot: 1, fielded: 1, stopped: 0 })
    expect(cols.reduce((n, c) => n + c.ideas.length, 0)).toBe(4)
  })
  it("counts: waiting, at risk or blocked, median days to first track, fielded", () => {
    // cleared 1 Nov. i2: first track 3 Nov = 2 days; i3: 11 Nov = 10 days; i4: no history, so its decision date 5 Nov = 4 days
    const c = boardCounts(ideas, NOW)
    expect(c.waiting).toBe(1)
    expect(c.atRiskOrBlocked).toBe(1)
    expect(c.medianDaysToFirstTrack).toBe(4) // middle of [2, 4, 10]
    expect(c.fielded).toBe(1)
  })
  it("FIX-16: fielded this year counts only moves to Fielded in the calendar year of now", () => {
    const f = (id: string, at: string) => ({ ...idea("approved", { track: "fielded", history: [{ at, by: ME, from: null, to: "fielded", reason: "" }] }), id })
    const last = f("l", "2025-12-30T15:00:00.000Z")
    const thisYear = f("t", "2026-03-01T15:00:00.000Z")
    expect(boardCounts([last, thisYear], NOW).fielded).toBe(1)
    expect(boardCounts([last], NOW).fielded).toBe(0)
    // no history: the decided time counts
    const noHist = { ...idea("approved", { track: "fielded", history: [], decidedAt: "2026-02-01T15:00:00.000Z" }), id: "n" }
    expect(boardCounts([noHist], NOW).fielded).toBe(1)
  })
  it("median is null when none have a first track", () => {
    expect(boardCounts([idea("approved")], NOW).medianDaysToFirstTrack).toBeNull()
  })
})

describe("applyNextStepChange", () => {
  const ok = (r: any) => {
    expect(r.ok).toBe(true)
    return r.nextStep as NextStep
  }
  const owner = { name: "Own", email: "own@x-gov.test" }

  it("set_track stamps decision, history, updatedAt", () => {
    const n = ok(applyNextStepChange(null, { type: "set_track", track: "buy", owner, milestone: { text: "Pick path", due: "2026-12-20" } }, ME, NOW))
    expect(n).toMatchObject({ track: "buy", owner, decidedBy: ME, decidedAt: NOW, updatedAt: NOW, stepsDone: [], blocked: null })
    expect(n.history).toEqual([{ at: NOW, by: ME, from: null, to: "buy", reason: "" }])
  })
  it("every change appends one history entry", () => {
    const a = ok(applyNextStepChange(null, { type: "set_track", track: "buy", owner }, ME, NOW))
    const b = ok(applyNextStepChange(a, { type: "update", stepsDone: ["path"], note: "went well" }, ME, "2026-12-03T15:00:00.000Z"))
    expect(b.history).toHaveLength(2)
    expect(b.history[1]).toMatchObject({ at: "2026-12-03T15:00:00.000Z", by: ME, from: "buy", to: "buy", note: "went well" })
    expect(b.updatedAt).toBe("2026-12-03T15:00:00.000Z")
    expect(b.decidedAt).toBe(NOW)
  })
  it("moving to another track clears steps and blocked, records from", () => {
    const a = step({ track: "buy", stepsDone: ["path"], blocked: { reason: "x", at: NOW } })
    const b = ok(applyNextStepChange(a, { type: "set_track", track: "pilot", owner }, ME, NOW))
    expect(b.stepsDone).toEqual([])
    expect(b.blocked).toBeNull()
    expect(b.history.at(-1)).toMatchObject({ from: "buy", to: "pilot" })
  })
  it("refuses an unknown track", () => {
    expect(applyNextStepChange(null, { type: "set_track", track: "nope" as any }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "suggest", track: "nope" as any }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("refuses to_decide as a destination", () => {
    expect(applyNextStepChange(null, { type: "set_track", track: "to_decide" }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("on_hold needs a reason and a date; stopped needs a reason", () => {
    expect(applyNextStepChange(null, { type: "set_track", track: "on_hold", revisitOn: "2027-01-10" }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "set_track", track: "on_hold", reason: "Funding", revisitOn: "" }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "set_track", track: "on_hold", reason: "Funding", revisitOn: "soon" }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "set_track", track: "stopped", reason: "  " }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    const h = ok(applyNextStepChange(null, { type: "set_track", track: "on_hold", reason: "Funding", revisitOn: "2027-01-10" }, ME, NOW))
    expect(h).toMatchObject({ reason: "Funding", revisitOn: "2027-01-10" })
    expect(ok(applyNextStepChange(null, { type: "set_track", track: "stopped", reason: "No longer needed" }, ME, NOW)).reason).toBe("No longer needed")
  })
  it("refuses a bad milestone or owner", () => {
    expect(applyNextStepChange(null, { type: "set_track", track: "buy", milestone: { text: "x", due: "12/20/2026" } }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "set_track", track: "buy", milestone: { text: " ", due: "2026-12-20" } }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(null, { type: "set_track", track: "buy", owner: { name: "", email: "" } }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("update refuses an unknown step key, or one from another track", () => {
    const a = step({ track: "buy" })
    expect(applyNextStepChange(a, { type: "update", stepsDone: ["nope"] }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
    expect(applyNextStepChange(a, { type: "update", stepsDone: ["run"] }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("update sets steps, milestone, blocked (stamped) and clears blocked", () => {
    const a = step({ track: "buy" })
    const b = ok(applyNextStepChange(a, { type: "update", stepsDone: ["path"], milestone: { text: "m", due: "2026-12-30" }, blocked: { reason: "Waiting on legal" } }, ME, NOW))
    expect(b).toMatchObject({ stepsDone: ["path"], milestone: { text: "m", due: "2026-12-30" }, blocked: { reason: "Waiting on legal", at: NOW } })
    expect(ok(applyNextStepChange(b, { type: "update", blocked: null }, ME, NOW)).blocked).toBeNull()
    expect(applyNextStepChange(a, { type: "update", blocked: { reason: " " } }, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("update needs a chosen track first", () => {
    expect(applyNextStepChange(null, { type: "update", stepsDone: [] }, ME, NOW)).toMatchObject({ ok: false, status: 409 })
  })
  it("suggest works only while to_decide", () => {
    const s = ok(applyNextStepChange(null, { type: "suggest", track: "market_research" }, ME, NOW))
    expect(s).toMatchObject({ track: "to_decide", suggested: { track: "market_research", by: ME, at: NOW }, updatedAt: NOW })
    expect(s.history).toHaveLength(1)
    expect(applyNextStepChange(step({ track: "buy" }), { type: "suggest", track: "pilot" }, ME, NOW)).toMatchObject({ ok: false, status: 409 })
  })
  it("a decision replaces the suggestion", () => {
    const s = ok(applyNextStepChange(null, { type: "suggest", track: "market_research" }, ME, NOW))
    expect(ok(applyNextStepChange(s, { type: "set_track", track: "buy", owner }, ME, NOW)).suggested).toBeNull()
  })
  it("refuses an unknown change type", () => {
    expect(applyNextStepChange(null, { type: "x" } as any, ME, NOW)).toMatchObject({ ok: false, status: 422 })
  })
  it("does not change the input", () => {
    const a = step({ track: "buy" })
    const copy = JSON.stringify(a)
    applyNextStepChange(a, { type: "update", stepsDone: ["path"] }, ME, NOW)
    expect(JSON.stringify(a)).toBe(copy)
  })
})
