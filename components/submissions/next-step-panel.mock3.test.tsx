// MOCK-3 (#440): the Next step panel on a cleared record matches Record.dc.html (ES2 only).
import { describe, it, expect } from "vitest"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import type { NextStep } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

const NOW = "2026-12-02T15:00:00.000Z"
const ME = { name: "Exec", email: "exec@x.gov" }
const OWN = { name: "J. Rivera", email: "own@x.gov" }
const HIST = [
  { at: "2026-11-02T15:00:00.000Z", from: "to_decide", to: "buy", by: ME, reason: "Award made; prove it on Q1 holds." },
  { at: "2026-11-05T15:00:00.000Z", from: "buy", to: "pilot", by: ME },
]

function idea(): Submission {
  const ns = {
    track: "pilot", owner: OWN, milestone: { text: "Kickoff", due: "2026-12-20" }, revisitOn: null, reason: "", stepsDone: [], blocked: null,
    decidedBy: ME, decidedAt: "2026-11-05T15:00:00.000Z", updatedAt: "2026-12-01T15:00:00.000Z", suggested: null, history: HIST,
  } as unknown as NextStep
  return { id: "i1", submittedAt: "2026-10-01T15:00:00.000Z", formData: { reviewStatus: "approved", bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, nextStep: ns } as never }
}
const mount = () => render(<NextStepSection submission={idea()} viewer={{ role: "admin", email: "exec@x.gov" }} tenant={es2} now={NOW} />)

describe("MOCK-3 next step panel", () => {
  it("has a blue top rule and four labelled blocks: next step, health, owner, next milestone", () => {
    const el = mount()
    const panel = el.querySelector('[data-testid="next-step-panel"]')!
    expect(panel.className).toContain("border-t-[3px]")
    const labels = Array.from(panel.querySelectorAll('[data-ns="label"]')).map((l) => l.textContent)
    expect(labels).toEqual(["Next step", "Health", "Owner", "Next milestone"])
    expect(panel.querySelector('[data-ns="health"]')!.textContent).toContain("On track")
  })

  it("the day line says who set the step and when", () => {
    const el = mount()
    expect(el.querySelector('[data-ns="day-line"]')!.textContent).toBe("Day 28 in this step · set by Exec, 5 Nov")
  })

  it("draws a strip of steps, each with a state and a when line", () => {
    const el = mount()
    const items = Array.from(el.querySelectorAll('[data-ns="step-strip"] li'))
    expect(items.map((i) => i.getAttribute("data-state"))).toEqual(["past", "past", "past", "current", "next"])
    expect(items.map((i) => i.querySelector('[data-ns="when"]')!.textContent)).toEqual(["1 Oct", "1 Nov", "2 Nov to 5 Nov", "From 5 Nov", "Leader decides"])
  })

  it("keeps the history in its own panel, with the reason in quotes, and not inside the main panel", () => {
    const el = mount()
    const panel = el.querySelector('[data-testid="next-step-panel"]')!
    expect(panel.querySelector('[data-testid="next-step-history"]')).toBeNull()
    const hist = el.querySelector('[data-testid="next-step-history-panel"]')!
    expect(hist.querySelector("h2")!.textContent).toBe("Next step history")
    expect(hist.textContent).toContain('Buy to Pilot')
    expect(hist.textContent).toContain("“Award made; prove it on Q1 holds.”")
  })

  it("shows no success measures, why-a-pilot or came-from tiles: the idea record has no such data", () => {
    const el = mount()
    for (const t of ["Success measures", "Why a pilot", "Came from"]) expect(el.textContent).not.toContain(t)
  })
})
