// MOCK-2: Compare and decide, and the Choose a next step panel, match docs/design/board/Compare.dc.html and NextStep.dc.html (ES2 only).
import { describe, it, expect, afterEach, vi } from "vitest"
import { act } from "react"
import { InvestmentBoard } from "./investment-board"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import { render, BandHost } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-04T15:00:00.000Z"
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

function idea(id: string, title: string, office: string, signedOffAt: string): Submission {
  return {
    id, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: signedOffAt,
    formData: {
      ...initialFormData, useCaseTitle: title, submitterOffice: office, readinessScore: "ready", reviewStatus: "approved",
      bureauSignoff: { bureau: office, decision: "approved", signedOffByName: "M. Ortiz", signedOffByEmail: "m@x-gov.test", signedOffAt },
      impactedUsersCount: "500+", estimatedCost: "Under $50K", userTimeSavings: "1-5-hours-week", costSavings: "250k-1m", relevantOkrs: "Audit readiness",
    } as unknown as FormData,
  } as Submission
}
const list = [idea("a", "Contract clause checker", "atr", "2026-11-20T15:00:00.000Z"), idea("b", "Travel voucher pre-check", "hrfm", "2026-11-27T15:00:00.000Z")]
const viewer = { role: "admin", email: "admin@example.test", name: "Ada" }
const advice = async () => ({ source: "rule" as const, advice: { track: "vendor_demos" as const, why: "See real products.", evidence: [], pilotFirst: false } })
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })))
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

async function compare() {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  const el = render(<BandHost><InvestmentBoard submissions={list} viewer={viewer} now={NOW} fetchAdvice={advice} /></BandHost>)
  click(Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === "Compare and decide")!)
  for (const s of list) click(el.querySelector(`[aria-label="Compare ${s.formData.useCaseTitle}"]`)!)
  click(Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Compare selected")!)
  await flush()
  return el
}

describe("MOCK-2 Compare and decide", () => {
  it("is a table with the mock's corner label and column heads: title, then office and cleared date", async () => {
    const el = await compare()
    const table = el.querySelector("table")!
    expect(table).not.toBeNull()
    const heads = Array.from(table.querySelectorAll("thead th")).map((h) => h.textContent!)
    expect(heads[0]).toBe("Same rows, side by side")
    expect(heads[1]).toContain("Contract clause checker")
    expect(heads[1]).toContain("cleared 20 Nov")
    expect(heads[2]).toContain("cleared 27 Nov")
  })
  it("lists the rows in the mock's order, ending in Your call", async () => {
    const el = await compare()
    const rows = Array.from(el.querySelectorAll("table tbody th[scope='row']")).map((h) => h.textContent!)
    expect(rows).toEqual([
      "Next step", "Owner", "Risk level and reason", "High impact?", "Users", "Time saved", "Cost saved", "Tied to a priority",
      "Do we already have this?", "Estimated cost to deliver", "Suggested next step", "Your call",
    ])
  })
  it("keeps the sample-data line under each cost figure", async () => {
    const el = await compare()
    expect(el.textContent).toContain("Sample data. Not a real estimate.")
  })
  it("puts a Choose next step button for each idea in the Your call row", async () => {
    const el = await compare()
    const last = Array.from(el.querySelectorAll("table tbody tr")).pop()!
    expect(Array.from(last.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["Choose next step", "Choose next step"])
  })
  it("ends with an advice panel that says it is a rule's suggestion and the leader decides", async () => {
    const el = await compare()
    const box = el.querySelector('[data-testid="compare-advice"]')!
    expect(box.textContent).toContain("Suggested next steps for these 2 ideas")
    expect(box.textContent).toContain("Picked by rule · Your call decides")
  })
  it("hands the band its compare words", async () => {
    const el = await compare()
    expect(el.querySelector('[data-band="eyebrow"]')!.textContent).toBe("Decision Center · Compare and decide")
    expect(el.querySelector("h1")!.textContent).toBe("2 cleared ideas waiting on your call")
  })
  it("uses square corners and no shadow on the table box", async () => {
    const el = await compare()
    const cls = el.querySelector("table")!.parentElement!.className
    expect(cls).not.toMatch(/rounded|shadow/)
  })
})

// FIX-30 (#449): four differences left from the mock, ES2 only.
describe("FIX-30 Compare and decide, ES2", () => {
  const rowCells = (el: Element, label: string) => {
    const tr = Array.from(el.querySelectorAll("table tbody tr")).find((r) => r.querySelector("th")?.textContent === label)!
    return Array.from(tr.querySelectorAll("td"))
  }
  it("writes the risk reason in plain words: no PII, no decisional, no abbreviations, no model maker", async () => {
    const el = await compare()
    for (const td of rowCells(el, "Risk level and reason")) {
      expect(td.textContent).not.toMatch(/PII|decisional|American|open-source|Med\b/i)
      expect(td.textContent!.length).toBeGreaterThan(10)
    }
  })
  it("reads 'Low. No personal data, no decision about a person, and a person reviews every output.' for a clean profile", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const clean = { ...list[0], formData: { ...list[0].formData, involvesSensitiveData: "no", aiDecisionalImpact: "no", aiModelSourcing: "american", aiHumanReview: "yes" } } as unknown as Submission
    const el = render(<BandHost><InvestmentBoard submissions={[clean, list[1]]} viewer={viewer} now={NOW} fetchAdvice={advice} /></BandHost>)
    click(Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === "Compare and decide")!)
    for (const s of [clean, list[1]]) click(el.querySelector(`[aria-label="Compare ${s.formData.useCaseTitle}"]`)!)
    click(Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Compare selected")!)
    await flush()
    expect(rowCells(el, "Risk level and reason")[0].textContent).toBe("Low. No personal data, no decision about a person, and a person reviews every output.")
  })
  it("prints 'Not given' and no long dash when time saved or cost saved is empty", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const bare = { ...list[0], formData: { ...list[0].formData, userTimeSavings: "", costSavings: "", impactedUsersCount: "" } } as unknown as Submission
    const el = render(<BandHost><InvestmentBoard submissions={[bare, list[1]]} viewer={viewer} now={NOW} fetchAdvice={advice} /></BandHost>)
    click(Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === "Compare and decide")!)
    for (const s of [bare, list[1]]) click(el.querySelector(`[aria-label="Compare ${s.formData.useCaseTitle}"]`)!)
    click(Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Compare selected")!)
    await flush()
    for (const label of ["Users", "Time saved", "Cost saved"]) {
      expect(rowCells(el, label)[0].textContent).toBe("Not given")
      expect(rowCells(el, label)[0].textContent).not.toContain("—")
    }
  })
  it("gives every idea column an equal share after the 220-pixel label column", async () => {
    const el = await compare()
    const table = el.querySelector("table")!
    expect(table.className).toContain("table-fixed")
    const cols = Array.from(table.querySelectorAll("colgroup col"))
    expect(cols).toHaveLength(3)
    expect(cols[0].getAttribute("style")).toContain("220px")
    expect(cols[1].getAttribute("style")).toBe(cols[2].getAttribute("style"))
  })
  it("shows no value in bold", async () => {
    const el = await compare()
    for (const label of ["Risk level and reason", "High impact?", "Users", "Time saved", "Cost saved", "Tied to a priority"]) {
      for (const td of rowCells(el, label)) expect(td.innerHTML).not.toMatch(/font-(semi)?bold|<strong|<b>/)
    }
  })
})

describe("FIX-30 other sites keep today's compare rows", () => {
  it("leaves the shared Users, Time saved and Cost saved rows bold, with a dash when empty", async () => {
    const { COMPARE_ROWS } = await import("./comparison-view")
    const empty = { ...list[0], formData: { ...list[0].formData, userTimeSavings: "" } } as unknown as Submission
    const row = COMPARE_ROWS.find((r) => r.label === "Time saved")!
    const html = render(<div>{row.render(empty)}</div>).innerHTML
    expect(html).toContain("font-semibold")
    expect(html).toContain("—")
  })
})

describe("MOCK-2 Choose a next step panel", () => {
  const sub = { ...list[1], formData: { ...list[1].formData, nextStep: undefined } } as Submission
  async function open() {
    render(<NextStepSection submission={sub} viewer={viewer} tenant={es2} people={[]} now={NOW} fetchAdvice={advice} />)
    const b = Array.from(document.body.querySelectorAll("button")).find((x) => x.textContent?.trim() === "Choose a next step")!
    act(() => b.click())
    await flush()
    return document.body.querySelector('[role="dialog"]') as HTMLElement
  }
  it("heads the panel with a small label, the idea title, and office, risk and who cleared it", async () => {
    const d = await open()
    expect(d.querySelector('[data-panel="eyebrow"]')!.textContent).toBe("Choose a next step")
    expect(d.querySelector("h2")!.textContent).toBe("Travel voucher pre-check")
    expect(d.querySelector('[data-panel="meta"]')!.textContent).toContain("cleared 27 Nov by reviewer M. Ortiz")
  })
  it("shows the suggestion as one line: the next step, why, and where it came from", async () => {
    const d = await open()
    const box = d.querySelector('[data-testid="next-step-advice"]')!
    expect(box.textContent).toContain("Suggested next step: Vendor demos.")
    expect(box.textContent).toContain("See real products.")
    expect(box.textContent).toContain("Suggested by rule.")
  })
  it("names the chosen next step over its steps and gives its rule line", async () => {
    const d = await open()
    expect(d.querySelector('[data-panel="steps-label"]')!.textContent).toBe("Steps in Vendor demos")
    expect(d.querySelector('[data-panel="rule"]')!.textContent).toMatch(/^Rule: /)
  })
  it("labels the reason for the two next steps that need one, and keeps it required", async () => {
    const d = await open()
    expect(d.textContent).toContain("Reason (required for On hold and Stopped)")
    const hold = Array.from(d.querySelectorAll("button[aria-pressed]")).find((b) => b.textContent!.startsWith("On hold"))!
    act(() => (hold as HTMLElement).click())
    const set = Array.from(d.querySelectorAll("button")).find((b) => b.textContent === "Set next step") as HTMLButtonElement
    expect(set.disabled).toBe(true)
  })
  it("ends with a note on what is kept, and no pill or shadow on the panel", async () => {
    const d = await open()
    expect(d.textContent).toContain("Who decided and when is kept.")
    expect(d.className).toContain("shadow-none")
  })
})
