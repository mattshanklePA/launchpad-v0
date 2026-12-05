// IB-5: the Decision Center as the investment board, on ES2; and the other
// sites still rendering today's list.

import { describe, it, expect, afterEach, vi } from "vitest"
import { act } from "react"
import { InvestmentBoard } from "./investment-board"
import { DecisionCenter } from "./decision-center"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { NextStep, TrackId } from "@/lib/nextSteps"
import { boardColumns, boardCounts } from "@/lib/nextSteps"
import { render } from "@/components/cockpit/test-utils"
import { officeRows, officeTotals } from "@/lib/investmentBoard"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-02T15:00:00.000Z"
const P = { name: "Pat", email: "pat@example.test" }
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function idea(id: string, track: TrackId | null, office = "atr", ns: Partial<NextStep> = {}): Submission {
  const nextStep = track && {
    track, owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
    decidedBy: P, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z", suggested: null,
    history: [{ at: "2026-11-20T15:00:00.000Z", by: P, from: null, to: track, reason: "" }], ...ns,
  }
  return {
    id, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { ...initialFormData, useCaseTitle: `Idea ${id}`, submitterOffice: office, readinessScore: "ready", ...(nextStep ? { nextStep } : {}) } as unknown as FormData,
  } as Submission
}
const ideas = [
  idea("a", null),
  idea("b", "market_research", "hrfm"),
  idea("c", "buy", "atr", { blocked: { reason: "Waiting on funds", at: NOW } }),
  idea("d", "pilot", "hrfm", { milestone: { text: "Kickoff", due: "2026-11-01" } }),
  idea("e", "fielded"),
  idea("f", "on_hold", "atr", { revisitOn: "2027-01-01", reason: "Later" }),
  idea("g", "stopped", "atr", { reason: "No" }),
  idea("h", "to_decide", "atr", { suggested: { track: "buy", by: P, at: NOW } } as Partial<NextStep>),
]
const viewer = { role: "admin", email: "admin@example.test", name: "Ada" }
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })))
const change = (el: HTMLSelectElement, v: string) => act(() => {
  el.value = v
  el.dispatchEvent(new Event("change", { bubbles: true }))
})
const tab = (el: HTMLElement, name: string) => Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === name)!
const board = (extra: Partial<Parameters<typeof InvestmentBoard>[0]> = {}) => {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  return render(<InvestmentBoard submissions={ideas} viewer={viewer} now={NOW} {...extra} />)
}

describe("investment board on ES2", () => {
  it("shows the headline and line, and switches tabs", () => {
    const el = board()
    // MOCK-1: the band reads "Decision Center" with the headline and line under it (no band outside the shell: the page says it).
    expect(el.querySelector("h1")!.textContent).toBe("Decision Center")
    expect(el.textContent).toContain("Every cleared idea and its next step. Cleared means it passed the governance gate. The next step is your investment call.")
    expect(Array.from(el.querySelectorAll('[role="tab"]')).map((t) => t.textContent)).toEqual(["Board", "Compare and decide", "Status"])
    expect(tab(el, "Board").getAttribute("aria-selected")).toBe("true")
    expect(el.querySelector('[data-testid="board-measures"]')).not.toBeNull()
    click(tab(el, "Status"))
    expect(el.querySelector('[data-testid="status-offices"]')).not.toBeNull()
    expect(el.querySelector('[data-testid="board-measures"]')).toBeNull()
    click(tab(el, "Compare and decide"))
    expect(el.querySelector('[data-cockpit="ranked-table"]')).not.toBeNull()
  })

  it("shows the four measures from boardCounts", () => {
    const el = board()
    const c = boardCounts(ideas, NOW)
    const vals = Array.from(el.querySelectorAll('[data-testid="board-measures"] dd[data-tile="value"]')).map((d) => d.textContent)
    expect(vals).toEqual([String(c.waiting), String(c.atRiskOrBlocked), String(c.medianDaysToFirstTrack ?? "—"), String(c.fielded)])
  })

  it("has columns and counts that match boardColumns, under phase headings", () => {
    const el = board()
    expect(Array.from(el.querySelectorAll("section[data-phase] > h2")).map((h) => h.textContent!.replace(/\s*\d+$/, ""))).toEqual(["DECIDE", "FIND", "GET", "PROVE AND FIELD"])
    for (const c of boardColumns(ideas, NOW)) {
      expect(el.querySelector(`[data-testid="count-${c.track.id}"]`)!.textContent).toBe(String(c.count))
    }
  })

  it("puts on hold and stopped in the strip, and shows the person's suggestion on To decide", () => {
    const el = board()
    const strip = el.querySelector('[data-testid="board-strip"]')!
    expect(strip.textContent).toContain("On hold")
    expect(strip.textContent).toContain("Stopped")
    const col = el.querySelector('[data-track="to_decide"]')!.textContent!
    expect(col).toContain("Suggested by Pat: Buy")
    // MOCK-1: an idea with no suggestion from a person shows Plumb's next step on its last line.
    expect(col).toContain("Plumb: ")
  })

  it("cards open the idea's record", () => {
    const el = board()
    const card = el.querySelector('[data-testid="board-card"]') as HTMLAnchorElement
    expect(card.getAttribute("href")).toMatch(/^\/submissions\//)
  })

  it("filters by office and health", () => {
    const el = board()
    change(el.querySelector("#ib-office") as HTMLSelectElement, "hrfm")
    expect(el.querySelectorAll('[data-testid="board-card"]').length).toBe(2)
    change(el.querySelector("#ib-office") as HTMLSelectElement, "")
    change(el.querySelector("#ib-health") as HTMLSelectElement, "blocked")
    expect(el.querySelectorAll('[data-testid="board-card"]').length).toBe(1)
  })

  it("status: table totals add up to the board, bars open the board by track, CSV downloads", () => {
    const onDownload = vi.fn()
    const el = board({ onDownload })
    click(tab(el, "Status"))
    const total = officeTotals(officeRows(ideas, NOW))
    const last = Array.from(el.querySelectorAll('[data-testid="status-offices"] tbody tr')).pop()!
    const cells = Array.from(last.querySelectorAll("td")).map((c) => c.textContent)
    expect(cells.slice(0, 6)).toEqual([total.toDecide, total.find, total.get, total.pilot, total.fielded, total.atRisk].map(String))
    expect(total.toDecide).toBe(boardCounts(ideas, NOW).waiting)
    expect(el.querySelector('[data-testid="status-attention"]')!.textContent).toContain("Waiting on funds")
    click(Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Download CSV")!)
    expect(onDownload).toHaveBeenCalledTimes(1)
    expect(onDownload.mock.calls[0][0].split("\n")[0]).toBe("Office,To decide,Find,Get,Pilot,Fielded,At risk,Median days in step")
    click(el.querySelector('[data-testid="status-bars"] button[aria-label*="Buy"]')!)
    expect(tab(el, "Board").getAttribute("aria-selected")).toBe("true")
    expect(el.querySelectorAll('[data-testid="board-card"]').length).toBe(1)
  })
})

describe("with the setting off", () => {
  it("DecisionCenter on doc renders today's list: heading, count line, Compare selected, no tabs", () => {
    process.env.NEXT_PUBLIC_TENANT = "doc"
    const el = render(<DecisionCenter submissions={ideas.slice(0, 2)} headingLevel="h1" />)
    expect(el.querySelector("h1")!.textContent).toBe("Decision Center")
    expect(Array.from(el.querySelectorAll("button")).map((b) => b.textContent).filter(Boolean)).toEqual(["Compare selected"])
    expect(el.querySelector('[role="tablist"]')).toBeNull()
    expect(el.textContent).not.toContain("Choose next step")
  })
})

const showAll = (el: HTMLElement) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Show all")
const countsOf = (el: HTMLElement) => Object.fromEntries(Array.from(el.querySelectorAll('[data-testid^="count-"]')).map((n) => [n.getAttribute("data-testid"), n.textContent]))

describe("FIX-15: a link's filter can be cleared", () => {
  it("track filter: label, button, then every column has its own count", () => {
    const el = board({ initialFilters: { track: "to_decide" } })
    expect(el.textContent).toContain("Showing: To decide")
    expect(countsOf(el)["count-buy"]).toBe("0")
    expect(showAll(el)).toBeTruthy()
    click(showAll(el)!)
    expect(showAll(el)).toBeUndefined()
    expect(el.textContent).not.toContain("Showing:")
    expect(countsOf(el)["count-buy"]).toBe("1")
  })
  it("group filter: same, and the office filter stays", () => {
    const el = board({ initialFilters: { group: "find", office: "hrfm" } })
    expect(el.textContent).toContain("Showing:")
    click(showAll(el)!)
    expect(showAll(el)).toBeUndefined()
    expect((el.querySelector("#ib-office") as HTMLSelectElement).value).toBe("hrfm")
  })
  it("no track or group: no button", () => {
    expect(showAll(board())).toBeUndefined()
    expect(showAll(board({ initialFilters: { risk: "low" } }))).toBeUndefined()
  })
})

describe("FIX-15: compare row", () => {
  const advice = (source: "rule" | "plumb") => async () => ({ source, advice: { track: "buy" as const, why: "Because.", evidence: [], pilotFirst: false } })
  const compare = async (source: "rule" | "plumb") => {
    const el = board({ fetchAdvice: advice(source) })
    click(tab(el, "Compare and decide"))
    for (const t of ["Idea a", "Idea b"]) click(el.querySelector(`[aria-label="Compare ${t}"]`)!)
    click(Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Compare selected")!)
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    return el.textContent!
  }
  it("labels the row Suggested next step, and a rule cell ends with Suggested by rule", async () => {
    const t = await compare("rule")
    expect(t).toContain("Suggested next step")
    expect(t).not.toContain("Plumb's suggested next step")
    expect(t).toContain("Suggested by rule")
    expect(t).not.toContain("From Plumb")
  })
  it("an assistant cell ends with From Plumb", async () => {
    const t = await compare("plumb")
    expect(t).toContain("From Plumb")
    expect(t).not.toContain("Suggested by rule")
  })
})
