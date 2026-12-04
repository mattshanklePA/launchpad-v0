// FIX-24: compact board cards, folding columns, sample cost line, "None yet".
import { describe, it, expect, afterEach, vi } from "vitest"
import { act } from "react"
import { InvestmentBoard } from "./investment-board"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { NextStep, TrackId } from "@/lib/nextSteps"
import { render } from "@/components/cockpit/test-utils"
import { DEFAULT_COPY } from "@/lib/tenant/copy"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-02T15:00:00.000Z"
const P = { name: "Pat", email: "pat@example.test" }
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function idea(id: string, track: TrackId | null, extra: Record<string, unknown> = {}, title = `Idea ${id}`, decidedAt = "2026-11-20T15:00:00.000Z", ns: Partial<NextStep> = {}): Submission {
  const nextStep = track && {
    track, owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
    decidedBy: P, decidedAt, updatedAt: "2026-11-25T15:00:00.000Z", suggested: null,
    history: [{ at: decidedAt, by: P, from: null, to: track, reason: "" }], ...ns,
  }
  return {
    id, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { ...initialFormData, useCaseTitle: title, submitterOffice: "atr", readinessScore: "ready", ...extra, ...(nextStep ? { nextStep } : {}) } as unknown as FormData,
  } as Submission
}
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })))
const board = (ideas: Submission[]) => {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  return render(<InvestmentBoard submissions={ideas} viewer={{ role: "admin", email: "a@example.test", name: "Ada" }} now={NOW} fetchAdvice={async () => ({ advice: null, source: "none" as const })} />)
}
const tab = (el: HTMLElement, name: string) => Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === name)!
const btn = (el: HTMLElement, text: string) => Array.from(el.querySelectorAll("button, a")).find((b) => b.textContent === text)

const twelve = Array.from({ length: 12 }, (_, i) => idea(`d${i}`, "to_decide"))
const cards = (el: HTMLElement) => el.querySelectorAll('[data-track="to_decide"] [data-testid="board-card"]')

describe("FIX-24 cards", () => {
  it("folds a long column to 5 and opens the rest in place", () => {
    const el = board(twelve)
    expect(cards(el).length).toBe(5)
    expect(btn(el, "Show 7 more")).toBeTruthy()
    expect(el.querySelector('[data-testid="count-to_decide"]')!.textContent).toBe("12")
    click(btn(el, "Show 7 more")!)
    expect(cards(el).length).toBe(12)
    expect(btn(el, "Show fewer")).toBeTruthy()
    click(btn(el, "Show fewer")!)
    expect(cards(el).length).toBe(5)
  })
  it("shows the oldest first", () => {
    const el = board([idea("new", "to_decide", {}, "Newer", "2026-12-01T15:00:00.000Z"), idea("old", "to_decide", {}, "Older", "2026-11-01T15:00:00.000Z")])
    expect(Array.from(cards(el)).map((c) => c.querySelector('[data-card="title"]')!.textContent)).toEqual(["Older", "Newer"])
  })
  it("MOCK-1 puts back what FIX-24 took off To decide: Needs a call and the last line", () => {
    const el = board(twelve)
    for (const c of Array.from(cards(el))) {
      expect(c.textContent).toContain("Needs a call")
      expect(c.textContent).toMatch(/AT&R/)
      expect(c.textContent).toMatch(/risk/i)
      expect(c.textContent).toMatch(/\d+ days/)
      expect(c.querySelector('[data-card="next"]')!.textContent).toMatch(/^Plumb: /)
    }
  })
  it("a long title is whole in the title attribute and accessible name", () => {
    const t = "T".repeat(70)
    const el = board([idea("x", "to_decide", {}, t)])
    const c = cards(el)[0]
    expect(c.getAttribute("aria-label")).toContain(t)
    expect(c.querySelector('[data-card="title"]')!.getAttribute("title")).toBe(t)
  })
  it("MOCK-1: other columns show status and the next milestone with its date", () => {
    const el = board([idea("p", "pilot", {}, "Pilot idea", undefined, { milestone: { text: "Kickoff", due: "2026-12-18" } })])
    const c = el.querySelector('[data-track="pilot"] [data-testid="board-card"]')!
    expect(c.textContent).toContain("On track")
    expect(c.textContent).toContain("Kickoff · 18 Dec")
  })
})

describe("FIX-24 cost row and empty values", () => {
  const compare = async (ideas: Submission[]) => {
    const el = board(ideas)
    click(tab(el, "Compare and decide"))
    for (const s of ideas) click(el.querySelector(`[aria-label="Compare ${s.formData.useCaseTitle}"]`)!)
    click(btn(el, "Compare selected")!)
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    return el
  }
  it("says sample data under a given cost, and not under Not given", async () => {
    const el = await compare([idea("a", "to_decide", { estimatedCost: "$140,000" }), idea("b", "to_decide")])
    const t = el.textContent!
    expect(t).toContain("$140,000")
    expect(t.split("Sample data. Not a real estimate.").length - 1).toBe(1)
    expect(t).toContain("Not given")
  })
  it("no sample line when no idea has a cost", async () => {
    const el = await compare([idea("a", "to_decide"), idea("b", "to_decide")])
    expect(el.textContent).not.toContain("Sample data. Not a real estimate.")
  })
  it("prints None yet, never a long dash, in the board and the Status table", () => {
    const el = board([])
    const m = el.querySelector('[data-testid="board-measures"]')!.textContent!
    expect(m).toContain("None yet")
    expect(m).not.toContain("—")
    click(tab(el, "Status"))
    const tbl = el.querySelector('[data-testid="status-offices"]')!.textContent!
    expect(tbl).toContain("None yet")
    expect(tbl).not.toContain("—")
  })
  it("has the two keys", () => {
    expect(DEFAULT_COPY.ibSampleCost).toBe("Sample data. Not a real estimate.")
    expect(DEFAULT_COPY.ibNoneYet).toBe("None yet")
  })
})
