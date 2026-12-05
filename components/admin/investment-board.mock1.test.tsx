// MOCK-1: the Decision Center board and Status tab match docs/design/board/*.dc.html (ES2 only).
import { describe, it, expect, afterEach, vi } from "vitest"
import { act } from "react"
import { InvestmentBoard } from "./investment-board"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { NextStep, TrackId } from "@/lib/nextSteps"
import { render, BandHost } from "@/components/cockpit/test-utils"
import { boardTileNotes, statusSummary, weekOfLabel } from "@/lib/investmentBoard"
import { DEFAULT_COPY } from "@/lib/tenant/copy"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-04T15:00:00.000Z"
const P = { name: "Pat", email: "pat@example.test" }
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function idea(id: string, track: TrackId | null, ns: Partial<NextStep> = {}, title = `Idea ${id}`, decidedAt = "2026-11-20T15:00:00.000Z"): Submission {
  const nextStep = track && {
    track, owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
    decidedBy: P, decidedAt, updatedAt: "2026-11-30T15:00:00.000Z", suggested: null,
    history: [{ at: decidedAt, by: P, from: null, to: track, reason: "" }], ...ns,
  }
  return {
    id, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { ...initialFormData, useCaseTitle: title, submitterOffice: "atr", readinessScore: "ready", ...(nextStep ? { nextStep } : {}) } as unknown as FormData,
  } as Submission
}
const ideas = [
  idea("a", null),
  idea("b", "market_research", { milestone: { text: "Summary", due: "2026-11-28" } }),
  idea("c", "buy", { blocked: { reason: "No team named yet", at: NOW }, owner: P }),
  idea("d", "pilot", { milestone: { text: "Mid-pilot review", due: "2026-12-19" }, owner: P }),
  idea("e", "fielded", { decidedAt: "2026-11-20T15:00:00.000Z" }),
  idea("f", "on_hold", { revisitOn: "2027-01-01", reason: "Later" }),
  idea("g", "stopped", { reason: "No" }),
  idea("h", "to_decide"),
]
const viewer = { role: "admin", email: "admin@example.test", name: "Ada" }
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })))
const board = (list: Submission[] = ideas) => {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  return render(<BandHost><InvestmentBoard submissions={list} viewer={viewer} now={NOW} /></BandHost>)
}
const card = (el: HTMLElement, track: string) => el.querySelector(`[data-track="${track}"] [data-testid="board-card"]`) as HTMLElement
const tab = (el: HTMLElement, name: string) => Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === name)!

describe("MOCK-1 band", () => {
  it("hands the eyebrow, title and the two lines to the page band", () => {
    const el = board()
    expect(el.querySelector('[data-band="eyebrow"]')!.textContent).toBe("Capability portfolio · All offices")
    expect(el.querySelector("h1")!.textContent).toBe("Decision Center")
  })
  it("the Status tab asks for its own band words and week", () => {
    const el = board()
    click(tab(el, "Status"))
    expect(el.querySelector('[data-band="eyebrow"]')!.textContent).toBe(`Decision Center · Status · Week of ${weekOfLabel(NOW)}`)
    expect(el.querySelector("h1")!.textContent).toBe("Where your cleared ideas stand")
  })
})

describe("MOCK-1 tiles", () => {
  it("numbers each tile and gives it a second line", () => {
    const el = board()
    const tiles = Array.from(el.querySelectorAll('[data-testid="board-measures"] > div')).map((t) => t.textContent!)
    expect(tiles[0]).toContain("01")
    expect(tiles[3]).toContain("04")
    const n = boardTileNotes(ideas, NOW)
    expect(tiles[0]).toContain(`Oldest waiting ${n.oldestWaitingDays} days`)
    expect(tiles[1]).toContain(`Of ${n.withNextStep} ideas with a next step`)
    expect(tiles[2]).toContain("Median, cleared to a leader’s call")
    expect(tiles[3]).toContain(`Median ${n.medianDaysToFielded} days from cleared`)
  })
  it("counts ideas with a next step as the ones not waiting, on hold or stopped", () => {
    expect(boardTileNotes(ideas, NOW).withNextStep).toBe(4)
  })
  it("has quiet second lines when there is nothing to say", () => {
    const n = boardTileNotes([], NOW)
    expect(n.oldestWaitingDays).toBeNull()
    expect(n.medianDaysToFielded).toBeNull()
  })
})

describe("MOCK-1 filter row", () => {
  it("says All offices and Any, and has Compare two to four at the right", () => {
    const el = board()
    expect(el.querySelector<HTMLSelectElement>("#ib-office option")!.textContent).toBe("All offices")
    expect(el.querySelector<HTMLSelectElement>("#ib-risk option")!.textContent).toBe("Any")
    expect(el.querySelector<HTMLSelectElement>("#ib-health option")!.textContent).toBe("Any")
    const b = Array.from(el.querySelectorAll("button")).find((x) => x.textContent === "Compare two to four")!
    expect(b).toBeTruthy()
    click(b)
    expect(tab(el, "Compare and decide").getAttribute("aria-selected")).toBe("true")
  })
})

describe("MOCK-1 columns and cards", () => {
  it("phases share the width 1, 3, 2, 2 and the board scrolls sideways", () => {
    const el = board()
    const grow = Array.from(el.querySelectorAll<HTMLElement>("section[data-phase]")).map((s) => s.style.flexGrow)
    expect(grow).toEqual(["1", "3", "2", "2"])
    expect(el.querySelector('[data-testid="board-scroll"]')!.className).toContain("overflow-x-auto")
  })
  it("phase headings are just the name", () => {
    const el = board()
    expect(Array.from(el.querySelectorAll("section[data-phase] > h2")).map((h) => h.textContent)).toEqual(["DECIDE", "FIND", "GET", "PROVE AND FIELD"])
  })
  it("a column is a shaded well with the name at the left and the count at the right", () => {
    const el = board()
    const well = el.querySelector('[data-track="market_research"]')!
    expect(well.getAttribute("data-well")).toBe("true")
    const head = well.querySelector("[data-column-head]")!
    expect(head.firstElementChild!.textContent).toBe("Market research")
    expect(head.lastElementChild!.textContent).toBe("1")
  })
  it("To decide cards show Needs a call, days, and Plumb's next step", () => {
    const c = card(board(), "to_decide")
    expect(c.textContent).toContain("Needs a call")
    expect(c.textContent).toMatch(/\d+ days/)
    expect(c.querySelector('[data-card="next"]')!.textContent).toMatch(/^Plumb: /)
  })
  it("a person's suggestion leads the last line on To decide", () => {
    const el = board([idea("h", "to_decide", { suggested: { track: "buy", by: P, at: NOW } })])
    expect(card(el, "to_decide").querySelector('[data-card="next"]')!.textContent).toBe("Suggested by Pat: Buy")
  })
  it("other columns show the next milestone and its date; an overdue one says was due", () => {
    const el = board()
    expect(card(el, "market_research").querySelector('[data-card="next"]')!.textContent).toBe("Summary was due 28 Nov")
    expect(card(el, "pilot").querySelector('[data-card="next"]')!.textContent).toBe("Mid-pilot review · 19 Dec")
  })
  it("a blocked card names why on the last line; Fielded says In use", () => {
    const el = board()
    expect(card(el, "buy").querySelector('[data-card="next"]')!.textContent).toBe("No team named yet")
    expect(card(el, "fielded").textContent).toContain("In use")
    expect(card(el, "fielded").textContent).toContain("Done")
  })
  // FIX-50 (5 Dec): two lines cut most titles short on the board's narrow columns; three read whole.
  it("a title may run to three lines", () => {
    const t = card(board(), "to_decide").querySelector('[data-card="title"]')!
    expect(t.className).toContain("line-clamp-3")
    expect(t.className).not.toContain("truncate")
  })
  it("every health tag is a square tag with a word", () => {
    const tag = card(board(), "pilot").querySelector('[data-cockpit="square-tag"]')!
    expect(tag.textContent).toBe("On track")
  })
})

describe("MOCK-1 strips and advice", () => {
  it("shows On hold and Stopped, each with its count and one line", () => {
    const el = board()
    const strips = Array.from(el.querySelectorAll('[data-testid="board-strip"] [data-strip]'))
    expect(strips.map((s) => s.getAttribute("data-strip"))).toEqual(["on_hold", "stopped"])
    expect(strips[0].textContent).toContain("On hold · 1")
    expect(strips[0].textContent).toContain("Each has a reason and a date to look again. Returns to To decide on its date.")
    expect(strips[1].textContent).toContain("Stopped · 1")
    expect(strips[1].textContent).toContain("Closed with a reason. Kept in the record.")
  })
  it("shows a line of Plumb's advice about the board", () => {
    const el = board()
    const a = el.querySelector('[data-testid="board-advice"]')!
    expect(a.textContent).toMatch(/^Plumb's advice: /)
  })
  it("says so when nothing is waiting", () => {
    const el = board([idea("e", "fielded")])
    expect(el.querySelector('[data-testid="board-advice"]')!.textContent).toBe(`Plumb's advice: ${DEFAULT_COPY.ibAdviceNoneWaiting}`)
  })
})

describe("MOCK-1 Status tab", () => {
  const status = () => { const el = board(); click(tab(el, "Status")); return el }
  it("has By next step with the footer line, and Needs your attention with its sub line", () => {
    const t = status().textContent!
    expect(t).toContain("By next step")
    expect(t).toContain("Each row opens the board, filtered to that step.")
    expect(t).toContain("Needs your attention")
    expect(t).toContain("At risk means a date passed or 30 days with no update.")
  })
  it("the band line counts cleared ideas, ideas with a next step and an owner, and those that need attention", () => {
    const s = statusSummary(ideas, NOW)
    expect(s).toEqual({ cleared: 8, withOwner: 2, attention: expect.any(Number) })
    const el = status()
    expect(el.querySelector('[data-band="subtitle"]')!.textContent).toContain(`${s.cleared} cleared ideas. ${s.withOwner} have a next step and an owner. ${s.attention} need your attention.`)
  })
  it("attention rows carry a square tag and the track", () => {
    const el = status()
    const row = el.querySelector('[data-testid="status-attention"] li')!
    expect(row.querySelector('[data-cockpit="square-tag"]')).toBeTruthy()
    expect(row.textContent).toContain(" · ")
  })
  it("the office table keeps its words in capitals and its Download CSV button", () => {
    const el = status()
    const heads = Array.from(el.querySelectorAll('[data-testid="status-offices"] thead th')).map((h) => h.textContent)
    expect(heads).toEqual(["Office", "To decide", "Find", "Get", "Pilot", "Fielded", "At risk", "Median days in step"])
    expect(Array.from(el.querySelectorAll("button")).some((b) => b.textContent === "Download CSV")).toBe(true)
  })
  it("the track bars are coloured by meaning", () => {
    const el = status()
    const bar = (id: string) => el.querySelector(`[data-testid="status-bars"] [data-bar="${id}"]`)!.getAttribute("data-tone")
    expect(bar("to_decide")).toBe("attention")
    expect(bar("pilot")).toBe("info")
    expect(bar("fielded")).toBe("healthy")
    expect(bar("on_hold")).toBe("muted")
  })
})

describe("MOCK-1 ways in (words)", () => {
  it("has the mock's lines for the home item, the cleared confirmation and the report block", () => {
    expect(DEFAULT_COPY.homeOldestMany).toBe("Oldest waiting {n} days. {assistant} suggests a step for each.")
    expect(DEFAULT_COPY.rvBody).toBe("A leader decides what happens next. You can suggest one.")
    expect(DEFAULT_COPY.rpAtRisk).toBe("Each count opens the board, filtered. {n} at risk or blocked.")
  })
})
