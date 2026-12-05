import { describe, it, expect, vi } from "vitest"
import { act } from "react"
import { render } from "@/components/cockpit/test-utils"
import { ReportView } from "./report-view"
import { buildReportResponse, type ReportResponse } from "@/lib/portfolioReportApi"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { SessionClaims } from "@/lib/session/token"

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

// MOCK-5: /report matches docs/design/cockpit/Portfolio-Report.dc.html. ES2 only.
const NOW = Date.parse("2026-12-10T17:00:00Z")
const admin = { userId: "u", email: "a@es2.demo", name: "A", role: "admin", businessUnit: null, office: null, iat: 0, exp: 0 } as SessionClaims
function data(): ReportResponse {
  const r = buildReportResponse(es2SeedSubmissions, admin, es2, null, NOW)
  if (r.status !== 200) throw new Error("no report")
  return r.body
}
const text = (el: Element | null | undefined) => el?.textContent ?? ""
const click = (el: Element) => act(() => void (el as HTMLElement).click())
const buttons = (root: Element) => [...root.querySelectorAll("button")]
const byText = (root: Element, label: string) => buttons(root).find((b) => text(b) === label)
const panels = (c: HTMLElement) => [...c.querySelectorAll('[data-cockpit="measure-panel"]')]

describe("MOCK-5 ES2: measure panels", () => {
  it("Risk is the wide panel (1.4 : 1 : 1)", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    expect(c.querySelector('[data-cockpit="measure-row"]')!.className).toContain("lg:grid-cols-[1.4fr_1fr_1fr]")
  })

  it("Risk names the most common reason with its count", () => {
    const d = data()
    d.report.summary.risk = { ...d.report.summary.risk, high: 6, topReason: { text: "affects decisions about people", count: 4 } }
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(text(panels(c)[0])).toContain("Most common reason: affects decisions about people (4 of 6)")
  })

  it("Decisions shows the goal as a hollow dot beside the median, with goal 14 in the caption, and links to the breakdown", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    const p = panels(c)[1]
    expect(p.querySelector('[data-track-dot="planned"]')).not.toBeNull()
    expect(p.querySelector('[data-track-dot="actual"]')).not.toBeNull()
    expect(text(p.querySelector("[data-track-label]"))).toMatch(/^Median .* to decide \(solid\) · goal 14 \(hollow\)$/)
    expect([...p.querySelectorAll("a")].map(text)).toContain("Open the breakdown")
  })
})

describe("MOCK-5 ES2: data check", () => {
  it("is one line that opens to the ideas missing a measure", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const box = c.querySelector('details[data-report="data-check"]') as HTMLDetailsElement
    expect(box).not.toBeNull()
    expect(box.open).toBe(false)
    expect(text(box.querySelector("summary"))).toContain("Data check:")
    expect(text(box.querySelector("summary"))).toContain("have an office and a risk level")
    if (d.report.summary.dataCheck.noMeasure > 0) expect(text(box)).toContain("missing a measure")
  })
})

describe("MOCK-5 ES2: Every idea", () => {
  it("each office has a header line with the median and a Focus button; Focus narrows the list to that office", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    const heads = [...c.querySelectorAll("[data-report-group] [data-group-name]")]
    expect(heads.length).toBeGreaterThan(1)
    const first = c.querySelector("[data-report-group]")!
    const name = first.getAttribute("data-report-group")!
    expect(text(first.querySelector("th"))).toMatch(/median \d+ days?|no decisions yet/)
    click(byText(first, "Focus")!)
    const left = [...c.querySelectorAll("[data-report-group]")].map((g) => g.getAttribute("data-report-group"))
    expect(left).toEqual([name])
  })

  it("rows are ranked #1, #2 and so on, restarting under each office", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    for (const g of c.querySelectorAll("[data-report-group]")) {
      const ranks = [...g.querySelectorAll("[data-report-idea] [data-rank]")].map(text)
      if (ranks.length === 0) continue
      expect(ranks.slice(0, 2)).toEqual(ranks.length > 1 ? ["#1", "#2"] : ["#1"])
    }
  })

  it("a row opens in place to a detail grid and closes again; Expand all opens every shown row", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const row = c.querySelector("[data-report-idea]")!
    const id = row.getAttribute("data-report-idea")!
    const toggle = row.querySelector("button[aria-expanded]") as HTMLElement
    expect(toggle.getAttribute("aria-expanded")).toBe("false")
    expect(c.querySelector(`[data-report-detail="${id}"]`)).toBeNull()
    click(toggle)
    const detail = c.querySelector(`[data-report-detail="${id}"]`)!
    expect(toggle.getAttribute("aria-expanded")).toBe("true")
    for (const label of ["What it does", "Who uses it", "How success is measured", "Reviewer", "Next step"]) expect(text(detail)).toContain(label)
    expect(text(detail)).toMatch(/Why (high|moderate|low|medium) risk|Risk not assessed yet/i)
    expect((detail.querySelector("a") as HTMLAnchorElement).getAttribute("href")).toBe(`/submissions/${id}`)
    click(toggle)
    expect(c.querySelector(`[data-report-detail="${id}"]`)).toBeNull()
    click(byText(c, "Expand all")!)
    expect(c.querySelectorAll("[data-report-detail]").length).toBe(c.querySelectorAll("[data-report-idea]").length)
    click(byText(c, "Collapse all")!)
    expect(c.querySelectorAll("[data-report-detail]")).toHaveLength(0)
  })
})

describe("MOCK-5: uspto, doc and dow render as today", () => {
  it("no goal dot, no Focus, no rank, no detail, no opening data check, old link words", () => {
    for (const t of [uspto, doc, dow]) {
      const c = render(<ReportView data={data()} tenant={t} />)
      expect(panels(c)[1].querySelector('[data-track-dot="planned"]')).toBeNull()
      expect([...panels(c)[1].querySelectorAll("a")].map(text)).toContain("See the decided ideas")
      expect(byText(c, "Focus")).toBeUndefined()
      expect(byText(c, "Expand all")).toBeUndefined()
      expect(c.querySelector("[data-rank]")).toBeNull()
      expect(c.querySelector("button[aria-expanded]")).toBeNull()
      expect(c.querySelector("details")).toBeNull()
      expect(c.querySelector('p[data-report="data-check"]')).not.toBeNull()
    }
  })
})
