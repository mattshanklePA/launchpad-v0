// FIX-18: the picked step looks picked, the board fits the page, the path line,
// history wording, cleared milestone, progress, compare wording and compare rows.
import { describe, it, expect, vi, afterEach } from "vitest"
import { act } from "react"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { InvestmentBoard } from "@/components/admin/investment-board"
import { DecisionCenter } from "@/components/admin/decision-center"
import { ComparisonView } from "@/components/admin/comparison-view"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import type { NextStep } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn(async () => ({ advice: null, source: "none" })) }))

const NOW = "2026-12-02T15:00:00.000Z"
const ME = { name: "Exec", email: "exec@x-gov.test" }
const OWN = { name: "J. Rivera", email: "own@x-gov.test" }
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function idea(ns: Partial<NextStep> | null = {}, id = "i1"): Submission {
  const nextStep = ns && {
    track: "build_in_house", owner: OWN, milestone: { text: "Team and funding named", due: "2026-12-20" }, revisitOn: null, reason: "",
    stepsDone: [], blocked: null, decidedBy: ME, decidedAt: "2026-11-05T15:00:00.000Z", updatedAt: "2026-12-01T15:00:00.000Z", suggested: null,
    history: [{ at: "2026-11-05T15:00:00.000Z", by: ME, from: null, to: "build_in_house", reason: "" }], ...ns,
  }
  return {
    id, submittedAt: "2026-10-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { reviewStatus: "approved", useCaseTitle: `Idea ${id}`, bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, ...(nextStep ? { nextStep } : {}) } as any,
  } as Submission
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })
const none = async () => ({ advice: null, source: "none" as const })
const mount = (sub: Submission, extra: Record<string, unknown> = {}) =>
  render(<NextStepSection submission={sub} viewer={{ role: "admin", email: "a@x-gov.test" }} tenant={es2} people={[OWN, ME]} now={NOW} fetchAdvice={none} {...extra} />)
const click = (text: string) => { const b = Array.from(document.body.querySelectorAll("button")).find((x) => x.textContent?.trim() === text)!; act(() => b.click()) }
const tile = (label: string) => Array.from(document.body.querySelectorAll("button[aria-pressed]")).find((x) => x.textContent?.startsWith(label)) as HTMLElement

describe("FIX-18 tile", () => {
  it("the picked tile resolves to the active-blue border and blue background, not the base ones", async () => {
    mount(idea(), {})
    click("Change next step")
    await flush()
    const cls = tile("Build in-house").className.split(/\s+/)
    expect(cls).toContain("border-[var(--ks-active-blue)]")
    expect(cls).toContain("bg-blue-50")
    expect(cls).not.toContain("border-[var(--ks-limestone-dark)]")
    expect(cls).not.toContain("bg-white")
    const other = tile("Buy").className.split(/\s+/)
    expect(other).toContain("bg-white")
    expect(other).toContain("text-left")
  })
})

describe("FIX-18 board width", () => {
  it("no column has a fixed width and the board has no fixed min width past 1,200px", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const el = render(<InvestmentBoard submissions={[idea({}, "a"), idea({ track: "pilot" }, "b")]} viewer={{ role: "admin" }} now={NOW} />)
    const cols = Array.from(el.querySelectorAll("[data-track]"))
    expect(cols.length).toBeGreaterThanOrEqual(8)
    for (const c of cols) expect(c.className).not.toMatch(/(^|\s)w-\d+|(^|\s)w-\[|min-w-\[\d/)
    const inner = el.querySelector('[data-testid="board-scroll"]')!.firstElementChild!
    expect(inner.className).not.toContain("min-w-max")
    const m = inner.className.match(/min-w-\[(\d+)px\]/)
    expect(m ? Number(m[1]) : 0).toBeLessThan(1000)
  })
})

describe("FIX-18 record", () => {
  it("path line: Build in-house shows Pilot and Fielded next and never Buy", () => {
    const el = mount(idea())
    const items = Array.from(el.querySelectorAll('[data-ns="step-strip"] li')).map((l) => l.firstElementChild!.textContent!)
    expect(items).toEqual(["Submitted", "Cleared", "Build in-house", "Pilot", "Fielded"])
  })
  it("history: an entry with no from prints To decide", () => {
    const el = mount(idea())
    const h = el.querySelector('[data-testid="next-step-history"]')!.textContent!
    expect(h).toContain("To decide to Build in-house")
    expect(h).not.toContain("none")
  })
  it("progress: two of three steps ticked prints 2 of 3 steps done on the panel (MOCK-1: the card shows the next milestone instead)", () => {
    const s = idea({ stepsDone: ["team", "tracker"] })
    expect(mount(s).textContent).toContain("2 of 3 steps done")
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const board = render(<InvestmentBoard submissions={[s]} viewer={{ role: "admin" }} now={NOW} />)
    expect(board.querySelector('[data-testid="board-card"]')!.textContent).not.toContain("steps done")
  })
})

describe("FIX-18 change step", () => {
  const setValue = (el: HTMLInputElement, v: string) => act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })) })
  const field = (label: string) => { const l = Array.from(document.body.querySelectorAll("label")).find((x) => x.textContent?.trim().startsWith(label))!; return document.getElementById(l.htmlFor) as HTMLInputElement }
  const run = async (to: string) => {
    const save = vi.fn(async (_id: string, _c: any) => ({ ok: true as const, nextStep: (idea().formData as any).nextStep }))
    mount(idea(), { save })
    click("Change next step")
    await flush()
    if (to !== "Build in-house") act(() => tile(to).click())
    await act(async () => { click("Set next step"); await Promise.resolve() })
    return save.mock.calls[0][1]
  }
  it("moving to Pilot saves an empty milestone", async () => {
    expect((await run("Pilot")).milestone).toBeNull()
  })
  it("the milestone fields start empty after picking another track", async () => {
    mount(idea(), { save: vi.fn() })
    click("Change next step")
    await flush()
    expect(field("Next milestone").value).toBe("Team and funding named")
    act(() => tile("Pilot").click())
    expect(field("Next milestone").value).toBe("")
    expect(field("Milestone date").value).toBe("")
  })
  it("saving Build in-house again keeps it", async () => {
    expect((await run("Build in-house")).milestone).toEqual({ text: "Team and funding named", due: "2026-12-20" })
  })
})

describe("FIX-18 compare", () => {
  const two = [idea({}, "a"), idea({ track: "buy", owner: null, milestone: null }, "b")]
  it("Decision Center and compare words", () => {
    process.env.NEXT_PUBLIC_TENANT = "doc"
    const dc = render(<DecisionCenter submissions={two} />).textContent!
    expect(dc).toContain("Each cleared idea.")
    expect(dc).not.toContain("vetting")
    for (const t of ["doc", "es2"]) {
      process.env.NEXT_PUBLIC_TENANT = t
      const cv = render(<ComparisonView submissions={two} onClose={() => {}} />).textContent!
      expect(cv).toContain("The briefing is drafted from this table.")
      expect(cv).not.toContain("writes itself")
    }
  })
  it("with the board on, Next step and Owner rows render", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const el = render(<InvestmentBoard submissions={two} viewer={{ role: "admin" }} now={NOW} />)
    const click = (e: Element) => act(() => e.dispatchEvent(new MouseEvent("click", { bubbles: true })))
    click(Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === "Compare and decide")!)
    for (const t of ["Idea a", "Idea b"]) click(el.querySelector(`[aria-label="Compare ${t}"]`)!)
    click(Array.from(el.querySelectorAll("button")).find((x) => x.textContent === "Compare selected")!)
    const labels = Array.from(el.querySelectorAll("p, th")).map((p) => p.textContent)
    expect(labels).toContain("Next step")
    expect(labels).toContain("Owner")
    const t = el.textContent!
    expect(t).toContain("Build in-house · On track")
    expect(t).toContain("No owner yet")
  })
  it("without the board, the compare view has no Next step or Owner row", () => {
    for (const tn of ["uspto", "doc", "dow"]) {
      process.env.NEXT_PUBLIC_TENANT = tn
      const t = render(<ComparisonView submissions={two} onClose={() => {}} />).textContent!
      expect(t).not.toContain("No owner yet")
      expect(t).not.toMatch(/Owner/)
    }
  })
})
