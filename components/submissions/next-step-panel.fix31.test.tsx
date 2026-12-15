// FIX-31: the three boxes under the Next step panel (ES2 only).
import { describe, it, expect } from "vitest"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import type { NextStep } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

const NOW = "2026-12-04T15:00:00.000Z"
const ME = { name: "Avery Lang", email: "avery.lang@es2.demo" }
function idea(over: { metrics?: string; reason?: string; history?: NextStep["history"]; track?: NextStep["track"] } = {}): Submission {
  const ns = {
    track: over.track ?? "build_in_house", owner: null, milestone: null, revisitOn: null, reason: over.reason ?? "", stepsDone: [], blocked: null,
    decidedBy: ME, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-12-01T15:00:00.000Z", suggested: null,
    history: over.history ?? [{ at: "2026-11-20T15:00:00.000Z", from: null, to: "build_in_house", by: ME, reason: "" }],
  } as unknown as NextStep
  return { id: "i1", submittedAt: "2026-10-01T15:00:00.000Z", formData: { reviewStatus: "approved", successMetrics: over.metrics ?? "", bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, nextStep: ns } as never }
}
const mount = (s: Submission, tenant = es2) => render(<NextStepSection submission={s} viewer={{ role: "admin", email: "a@x-gov.test" }} tenant={tenant} now={NOW} />)
const boxes = (el: HTMLElement) => Array.from(el.querySelectorAll('[data-ns="box"]')).map((b) => b.textContent)

describe("FIX-31 three boxes", () => {
  it("shows Success measures, Why {step} and Came from, with plain empty-state words", () => {
    expect(boxes(mount(idea()))).toEqual([
      "Success measuresNo measure given yet",
      "Why Build in-houseNo reason given",
      "Came fromCleared 1 Nov",
    ])
  })
  it("fills them from what the record holds", () => {
    const s = idea({
      metrics: "Duplicates down 40%", reason: "Our own team can build this.", track: "pilot",
      history: [
        { at: "2026-11-02T15:00:00.000Z", from: null, to: "buy", by: ME, reason: "" },
        { at: "2026-11-05T15:00:00.000Z", from: "buy", to: "pilot", by: ME, reason: "Our own team can build this." },
      ],
    })
    expect(boxes(mount(s))).toEqual(["Success measuresDuplicates down 40%", "Why PilotOur own team can build this.", "Came fromBuy, ended 5 Nov"])
  })
  it("the timeline includes Fielded", () => {
    const el = mount(idea())
    const items = Array.from(el.querySelectorAll('[data-ns="step-strip"] li')).map((i) => i.textContent)
    expect(items.at(-1)).toContain("Fielded")
    expect(items.at(-1)).toContain("Leader decides")
  })
  it("a same-step update shows what changed in the history, never 'X to X'", () => {
    const s = idea({ history: [
      { at: "2026-11-20T15:00:00.000Z", from: null, to: "build_in_house", by: ME, reason: "" },
      { at: "2026-12-03T15:00:00.000Z", from: "build_in_house", to: "build_in_house", by: ME, reason: "", update: { done: 1, total: 3, stepsDone: ["Name the team and the money"] } },
    ] })
    const text = mount(s).querySelector('[data-testid="next-step-history"]')!.textContent!
    expect(text).toContain("Step done: Name the team and the money")
    expect(text).not.toContain("Build in-house to Build in-house")
  })
  it("a site with no investment board renders nothing", () => {
    expect(mount(idea(), doc).querySelector('[data-ns="box"]')).toBeNull()
  })
})

describe("FIX-38 #3: a To decide idea", () => {
  it("leaves out the Why box and reads Came from Cleared {date}", () => {
    const s = idea({ track: "to_decide", history: [] })
    expect(boxes(mount(s))).toEqual(["Success measuresNo measure given yet", "Came fromCleared 1 Nov"])
  })
})
