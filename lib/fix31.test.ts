// FIX-31: history lines that say what changed, and a timeline that runs to Fielded (ES2 only).
import { describe, it, expect } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import { applyNextStepChange, getTrack, historyLine, type NextStep, type NextStepHistoryEntry } from "@/lib/nextSteps"
import { timelineOf, cameFrom } from "@/lib/nextStepView"
import type { Submission } from "@/lib/submissions"

const P = { name: "Avery Lang", email: "avery.lang@es2.demo" }
const NOW = "2026-12-03T15:00:00.000Z"
const start: NextStep = {
  track: "build_in_house", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
  decidedBy: P, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z", suggested: null,
  history: [{ at: "2026-11-20T15:00:00.000Z", by: P, from: null, to: "build_in_house", reason: "" }],
}
const copy = tenantCopy(es2)
const last = (r: ReturnType<typeof applyNextStepChange>) => { if (!r.ok) throw new Error("refused"); return r.nextStep.history.at(-1)! }

describe("FIX-31 #4: a same-step update says what changed", () => {
  it("a step ticked reads 'Step done: {step}'", () => {
    const first = getTrack("build_in_house").steps[0]
    const e = last(applyNextStepChange(start, { type: "update", stepsDone: [first.key] }, P, NOW))
    expect(historyLine(e, copy)).toBe(`Step done: ${first.label}`)
  })
  it("a new milestone reads 'Milestone set: {milestone}, {date}'", () => {
    const e = last(applyNextStepChange(start, { type: "update", milestone: { text: "Team and funding named", due: "2026-12-18" } }, P, NOW))
    expect(historyLine(e, copy)).toBe("Milestone set: Team and funding named, 18 Dec")
  })
  it("saving the same step again through 'Change next step' also says what changed, never 'X to X'", () => {
    const e = last(applyNextStepChange(start, { type: "set_track", track: "build_in_house", milestone: { text: "Team and funding named", due: "2026-12-18" } }, P, NOW))
    expect(e.from).toBe(e.to)
    expect(historyLine(e, copy)).toBe("Milestone set: Team and funding named, 18 Dec")
  })
  it("a same-step entry with nothing recorded (older data) never reads 'X to X'", () => {
    const old: NextStepHistoryEntry = { at: NOW, by: P, from: "build_in_house", to: "build_in_house", reason: "" }
    const line = historyLine(old, copy)
    expect(line).not.toBeNull()
    expect(line).not.toMatch(/Build in-house to Build in-house/)
  })
  it("a real move stays a move", () => {
    expect(historyLine(last(applyNextStepChange(start, { type: "set_track", track: "buy" }, P, NOW)), copy)).toBeNull()
  })
})

const sub = (track: NextStep["track"], history: NextStepHistoryEntry[]): Submission => ({
  id: "x", submittedAt: "2026-10-01T15:00:00.000Z",
  formData: { reviewStatus: "approved", bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, nextStep: { ...start, track, history } } as never,
})

describe("FIX-31 #3: the timeline runs to Fielded", () => {
  it("Build in-house: ... Build in-house, Pilot, Fielded, with Fielded not reached", () => {
    const t = timelineOf(sub("build_in_house", start.history))
    expect(t.map((e) => e.key)).toEqual(["submitted", "cleared", "build_in_house", "pilot", "fielded"])
    expect(t.at(-1)!.state).toBe("next")
  })
  it("Pilot ends on Fielded; Fielded has nothing after it", () => {
    expect(timelineOf(sub("pilot", [{ at: NOW, by: P, from: null, to: "pilot", reason: "" }])).map((e) => e.key).at(-1)).toBe("fielded")
    expect(timelineOf(sub("fielded", [{ at: NOW, by: P, from: null, to: "fielded", reason: "" }])).filter((e) => e.key === "fielded")).toHaveLength(1)
  })
})

describe("FIX-31 #2: Came from", () => {
  it("is the cleared date for the first step", () => {
    expect(cameFrom(sub("build_in_house", start.history))).toEqual({ kind: "cleared", at: "2026-11-01T15:00:00.000Z" })
  })
  it("is the previous step and when it ended", () => {
    const h: NextStepHistoryEntry[] = [
      { at: "2026-11-02T15:00:00.000Z", by: P, from: null, to: "buy", reason: "" },
      { at: "2026-11-05T15:00:00.000Z", by: P, from: "buy", to: "pilot", reason: "Award made" },
    ]
    expect(cameFrom(sub("pilot", h))).toEqual({ kind: "step", track: "buy", at: "2026-11-05T15:00:00.000Z" })
  })
})

describe("FIX-31: the other sites are untouched", () => {
  it("uspto, doc and dow have no Next step setup", () => {
    for (const t of [uspto, doc, dow]) expect(t.features.investmentBoard).not.toBe(true)
    expect(es2.features.investmentBoard).toBe(true)
  })
})
