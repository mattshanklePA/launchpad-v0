import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act } from "react"
import { render } from "@/components/cockpit/test-utils"
import { ReportView } from "./report-view"
import { buildReportResponse, type ReportResponse } from "@/lib/portfolioReportApi"
import { es2 } from "@/lib/tenant/es2"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { getBusinessUnit } from "@/lib/reviewWorkflow"
import type { SessionClaims } from "@/lib/session/token"

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

// F5-2 (#319): the report screen body, from one fixed report object.
const NOW = Date.parse("2026-12-10T17:00:00Z")
const admin = { userId: "u", email: "a@es2.demo", name: "A", role: "admin", businessUnit: null, office: null, iat: 0, exp: 0 } as SessionClaims
function data(office: string | null = null): ReportResponse {
  const r = buildReportResponse(es2SeedSubmissions, admin, es2, office, NOW)
  if (r.status !== 200) throw new Error("no report")
  return r.body
}

const text = (el: Element) => el.textContent ?? ""
const click = (el: Element) => act(() => void (el as HTMLElement).click())
const rows = (c: HTMLElement) => [...c.querySelectorAll("[data-report-idea]")]
const heading = (c: HTMLElement, name: string) =>
  [...c.querySelectorAll("th[aria-sort]")].find((h) => text(h).toLowerCase().includes(name))!

describe("ReportView (ES2)", () => {
  it("renders the three measure panels with their questions and plain sentences from the report", () => {
    const d = data()
    const { risk, decisions, overlap } = d.report.summary
    const c = render(<ReportView data={d} tenant={es2} />)
    const panels = [...c.querySelectorAll('[data-cockpit="measure-panel"]')]
    expect(panels).toHaveLength(3)
    expect(text(panels[0])).toContain("Which ideas carry high risk, and why?")
    expect(text(panels[0])).toContain(`of ${risk.total} ideas are high risk.`)
    expect(text(panels[0]).startsWith("1Risk")).toBe(true)
    expect(text(panels[1])).toContain("Are leaders deciding, and how fast?")
    expect(text(panels[1])).toContain(`of ${d.report.ideas.length} decided. ${decisions.approved} cleared, ${decisions.notApproved} not approved.`)
    expect(text(panels[2])).toContain("Are offices building the same thing twice?")
    expect(text(panels[2])).toContain(`covering ${overlap.ideas} ideas`)
    expect(text(panels[2])).toContain("Largest:")
    // Risk is printed as words, never colour alone.
    for (const w of ["High", "Moderate", "Low"]) expect(text(panels[0])).toContain(w)
  })

  it("prints the context line, the data check and the footer with the demo note", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const offices = d.report.offices.rows.filter((r) => r.id)
    expect(text(c)).toContain(
      `${d.report.ideas.length} ideas from ${offices.filter((r) => r.ideas > 0).length} of ${offices.length} program offices · ${d.report.period.label}`,
    )
    expect(text(c)).toContain("Data check:")
    expect(text(c)).toContain("Prepared from Keystone on 10 Dec 2026. Internal. Not an official Army record. Demo data.")
    expect(text(c)).not.toContain("Since 1 Sep")
  })

  it("leaves out the demo note when the data is not demo data", () => {
    const c = render(<ReportView data={{ ...data(), demo: false }} tenant={es2} />)
    expect(text(c.querySelector("footer")!)).not.toContain("Demo data.")
  })

  it("the office table lists every office, including one with no ideas, and a totals row", () => {
    // The seed has no empty office, so take one office's ideas out.
    const gone = getBusinessUnit(es2SeedSubmissions[0])
    const left = es2SeedSubmissions.filter((s) => getBusinessUnit(s) !== gone)
    const r = buildReportResponse(left, admin, es2, null, NOW)
    if (r.status !== 200) throw new Error("no report")
    const d = r.body
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(text(c.querySelector('[data-report="data-check"]')!)).toMatch(/has no ideas yet|have no ideas yet/)
    const table = c.querySelector('[aria-label="By program office"] table')!
    const body = [...table.querySelectorAll("tbody tr")]
    expect(body.map((r) => text(r.querySelector("th")!))).toEqual(d.report.offices.rows.map((r) => r.label))
    const empty = d.report.offices.rows.find((r) => r.ideas === 0)
    expect(empty).toBeTruthy()
    expect(text(body.find((r) => text(r).startsWith(empty!.label))!)).toContain("No ideas yet")
    expect(text(table.querySelector("tfoot")!)).toContain(String(d.report.offices.totals.ideas))
  })

  it("the idea table shows 10 rows, then every idea", () => {
    const d = data()
    expect(d.report.ideas.length).toBeGreaterThan(10)
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(rows(c)).toHaveLength(10)
    const more = [...c.querySelectorAll("button")].find((b) => text(b) === `Show all ${d.report.ideas.length} ideas`)!
    click(more)
    expect(rows(c)).toHaveLength(d.report.ideas.length)
  })

  it("groups ideas by office with a heading each, and each title links to the record", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    const group = c.querySelector("[data-report-group]")!
    expect(group.querySelector('th[scope="rowgroup"]')).toBeTruthy()
    const first = rows(c)[0]
    const link = first.querySelector("a")!
    expect(link.getAttribute("href")).toMatch(/^\/submissions\//)
  })

  it("sorting changes the order and aria-sort", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    click([...c.querySelectorAll("button")].find((b) => text(b).startsWith("Show all"))!)
    expect(heading(c, "risk").getAttribute("aria-sort")).toBe("ascending")
    expect(heading(c, "idea").getAttribute("aria-sort")).toBe("none")
    click(heading(c, "idea").querySelector("button")!)
    expect(heading(c, "idea").getAttribute("aria-sort")).toBe("ascending")
    expect(heading(c, "risk").getAttribute("aria-sort")).toBe("none")
    const titles = (g: Element) => [...g.querySelectorAll("[data-report-idea] th a")].map(text)
    const asc = [...c.querySelectorAll("[data-report-group]")].map(titles)
    for (const t of asc) expect(t).toEqual([...t].sort((a, b) => a.localeCompare(b)))
    click(heading(c, "idea").querySelector("button")!)
    expect(heading(c, "idea").getAttribute("aria-sort")).toBe("descending")
    const desc = [...c.querySelectorAll("[data-report-group]")].map(titles)
    for (const t of desc) expect(t).toEqual([...t].sort((a, b) => b.localeCompare(a)))
  })

  it('the "No priority" link filters the table to ideas with no priority', () => {
    const d = data()
    const n = d.report.summary.dataCheck.noPriority
    const c = render(<ReportView data={d} tenant={es2} />)
    const link = [...c.querySelectorAll('[data-report="data-check"] a')].find((a) => text(a).endsWith("to no priority"))
    if (n === 0) {
      expect(link).toBeUndefined()
      return
    }
    expect(text(link!)).toBe(n === 1 ? "1 idea ties to no priority" : `${n} ideas tie to no priority`)
    click(link!)
    const all = [...c.querySelectorAll("button")].find((b) => text(b).startsWith("Show all"))
    if (all) click(all)
    expect(rows(c)).toHaveLength(n)
  })

  it("the No priority filter and the risk filter narrow the table", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    click([...c.querySelectorAll("button")].find((b) => text(b).startsWith("Show all"))!)
    const box = [...c.querySelectorAll("label")].find((l) => text(l).includes("No priority only"))!.querySelector("input")!
    click(box)
    const none = d.report.ideas.filter((i) => i.priority.labels.length === 0)
    expect(rows(c)).toHaveLength(none.length)
    for (const r of rows(c)) expect(text(r)).toContain("No priority")
    click(box)
    const select = [...c.querySelectorAll("label")].find((l) => text(l).startsWith("Risk"))!.querySelector("select")!
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!
      setter.call(select, "high")
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
    const high = d.report.ideas.filter((i) => i.riskLevel === "high")
    expect(rows(c)).toHaveLength(Math.min(high.length, 100))
    for (const r of rows(c)) expect(text(r)).toContain("High")
  })

  it("the panel links filter the table below", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    click([...c.querySelectorAll('[data-cockpit="measure-panel"] a')].find((a) => text(a) === "See the high-risk ideas")!)
    const all = [...c.querySelectorAll("button")].find((b) => text(b).startsWith("Show all"))
    if (all) click(all)
    expect(rows(c)).toHaveLength(d.report.summary.risk.high)
  })

  it("renders who holds each waiting idea, and the empty sentence when none wait", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const section = c.querySelector('section[aria-label="Needs a leader\'s decision"]')!
    expect(d.report.needsLeader.items.length).toBeGreaterThan(0)
    const first = d.report.needsLeader.items[0]
    expect(text(section)).toContain(first.heldBy)
    expect(text(section)).toContain("Who holds it")
    expect(text(section)).toContain(first.heldByKind === "reviewer" ? "Reviewer" : "Program office")
    const none = { ...d, report: { ...d.report, needsLeader: { items: [], openCount: 0 } } }
    const c2 = render(<ReportView data={none} tenant={es2} />)
    expect(text(c2)).toContain("Nothing is waiting on a leader today.")
  })

  it("holds Plumb's note place, shows what it is given there, and uses th scope on every table heading", () => {
    const c = render(<ReportView data={data()} tenant={es2} note={<p>THE NOTE</p>} briefing={<p>THE BRIEFING</p>} />)
    expect(text(c)).toContain("THE NOTE")
    expect(text(c)).toContain("THE BRIEFING")
    const bare = render(<ReportView data={data()} tenant={es2} />)
    expect(text(bare)).toContain("Plumb's portfolio note")
    expect(text(bare)).not.toContain("added in the next step")
    for (const th of c.querySelectorAll("th")) expect(th.getAttribute("scope")).toMatch(/^(col|row|rowgroup)$/)
    expect(c.querySelectorAll("h1")).toHaveLength(0)
    expect(c.querySelectorAll('[role="region"][tabindex="0"]').length).toBeGreaterThanOrEqual(3)
  })

  // NL-15 (#335): no raw record IDs on screen; the program name only.
  it("prints the program name under each idea and never the record ID", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(rows(c).length).toBeGreaterThan(0)
    for (const row of rows(c)) {
      const id = row.getAttribute("data-report-idea")!
      const idea = d.report.ideas.find((i) => i.id === id)!
      expect(text(row), id).not.toContain(id)
      expect(text(row), id).not.toMatch(/es2-[a-z0-9-]+/)
      if (idea.program) expect(text(row), id).toContain(idea.program)
    }
  })
})


// IB-6: the Cleared ideas by next step block
describe("IB-6 cleared ideas by next step", () => {
  it("is not drawn when the report has no counts (every site but ES2)", () => {
    const d = data()
    const without = { ...d, report: { ...d.report, clearedByNextStep: undefined } }
    expect(render(<ReportView data={without} tenant={es2} />).querySelector('[data-testid="cleared-by-next-step"]')).toBeNull()
  })
  it("shows five counts that match the report, each a link to the filtered board, and the at-risk line", () => {
    const d = data()
    const c = d.report.clearedByNextStep!
    const el = render(<ReportView data={d} tenant={es2} />)
    const block = el.querySelector('[data-testid="cleared-by-next-step"]')!
    expect(text(block)).toContain("Cleared ideas by next step")
    const links = [...block.querySelectorAll("a")]
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/decisions?track=to_decide", "/decisions?group=find", "/decisions?group=get", "/decisions?track=pilot", "/decisions?track=fielded",
    ])
    expect(links.map((a) => text(a))).toEqual([`To decide${c.toDecide}`, `Find${c.find}`, `Get${c.get}`, `Pilot${c.pilot}`, `Fielded${c.fielded}`]) // MOCK-1: the label sits above the number
    expect(text(block)).toContain(`${c.atRiskOrBlocked} at risk or blocked`)
  })
  it("reads Cleared, not Approved, in the decisions sentence", () => {
    const d = data()
    expect(text(render(<ReportView data={d} tenant={es2} />))).toContain(`${d.report.summary.decisions.approved} cleared`)
  })
})

// FIX-25: the Overlap panel is a summary; the full list is one hover away (ES2).
describe("FIX-25 overlap panel summary and popover", () => {
  const panel = (c: HTMLElement) => [...c.querySelectorAll('[data-cockpit="measure-panel"]')][2]
  const control = (c: HTMLElement) => [...c.querySelectorAll("button")].find((b) => text(b).startsWith("See the "))!
  const names = (d: ReportResponse) => d.report.summary.overlap.list.map((g) => g.title)
  const key = (k: string) => act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })))

  it("ES2 with three groups: summary only, no second or third group name", () => {
    const d = data()
    const [, second, third] = names(d)
    const p = panel(render(<ReportView data={d} tenant={es2} />))
    expect(names(d)).toHaveLength(3)
    expect(text(p)).not.toContain(second)
    expect(text(p)).not.toContain(third)
    expect(text(p)).toContain("Largest: Vendor Past-Performance Risk Scoring, 3 offices.")
    expect(text(p)).toContain("See the 3 groups")
    expect(text(p)).toContain("Review the 3 groups") // FIX-27: replaces "See the overlapping ideas" on ES2
  })

  it("focus then click opens a popover with every group, largest first, each with Decide and short office codes", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const btn = control(c)
    expect(btn.getAttribute("aria-expanded")).toBe("false")
    act(() => void btn.focus())
    click(btn)
    expect(btn.getAttribute("aria-expanded")).toBe("true")
    const pop = c.querySelector('[aria-label="Look-alike groups"]')!
    const items = [...pop.querySelectorAll("li")]
    expect(items).toHaveLength(3)
    expect(items.map((li) => text(li.querySelector("[data-group-name]")!))).toEqual(names(d))
    expect(text(items[0])).toContain("3 ideas")
    expect(text(items[0])).toContain("AT&R, LOG-FIN, BTS")
    expect(text(items[0])).not.toContain("Acquisition")
    for (const li of items) expect(text(li.querySelector("a")!)).toBe("Decide")
    expect(items[0].querySelector("a")!.getAttribute("href")).toBe(d.report.summary.overlap.list[0].href)
  })

  it("Escape closes it and aria-expanded goes true to false; a click outside closes it too", () => {
    const c = render(<ReportView data={data()} tenant={es2} />)
    const btn = control(c)
    click(btn)
    expect(btn.getAttribute("aria-expanded")).toBe("true")
    key("Escape")
    expect(btn.getAttribute("aria-expanded")).toBe("false")
    expect(c.querySelector('[aria-label="Look-alike groups"]')).toBeNull()
    click(btn)
    act(() => void document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })))
    expect(btn.getAttribute("aria-expanded")).toBe("false")
  })

  it("no groups: the number, the sentence, and no See the control", () => {
    const d = data()
    const none = { ...d, report: { ...d.report, summary: { ...d.report.summary, overlap: { groups: 0, ideas: 0, offices: 0, largest: undefined, list: [], open: { groups: 0, ideas: 0, offices: 0, largest: undefined, list: [], keptSeparate: 0, combined: 0 } } } } }
    const p = panel(render(<ReportView data={none} tenant={es2} />))
    expect(text(p)).toContain("No look-alike ideas found.")
    expect(text(p)).not.toContain("See the ")
    expect(p.querySelectorAll("button")).toHaveLength(0)
  })

  it("the print view lists every group in full, outside the panel", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    const print = c.querySelector('[data-report="overlap-print"]')!
    for (const n of names(d)) expect(text(print)).toContain(n)
    expect(print.className).toContain("print:block")
  })

  it("uspto, doc and dow render the panel as today: every group inline, no control, no print block", async () => {
    const { uspto } = await import("@/lib/tenant/uspto")
    const { doc } = await import("@/lib/tenant/doc")
    const { dow } = await import("@/lib/tenant/dow")
    const d = data()
    for (const t of [uspto, doc, dow]) {
      const c = render(<ReportView data={d} tenant={t} />)
      const p = panel(c)
      for (const n of names(d)) expect(text(p)).toContain(n)
      expect(text(p)).toContain("Largest: Vendor Past-Performance Risk Scoring, in ")
      expect(text(p)).not.toContain("See the 3 groups")
      expect(c.querySelector('[data-report="overlap-print"]')).toBeNull()
    }
  })
})

// FIX-27: every overlap link opens the look-alike groups, and each group opens its review screen (ES2).
describe("FIX-27 review the groups", () => {
  const panel = (c: HTMLElement) => [...c.querySelectorAll('[data-cockpit="measure-panel"]')][2]
  const lastLink = (c: HTMLElement, label: string) =>
    [...panel(c).querySelectorAll("a, button")].find((e) => text(e) === label) as HTMLElement | undefined
  const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement | null
  let prev: string | undefined
  beforeEach(() => {
    prev = process.env.NEXT_PUBLIC_TENANT
    process.env.NEXT_PUBLIC_TENANT = "es2"
  })
  afterEach(() => {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
    else process.env.NEXT_PUBLIC_TENANT = prev
  })
  const withGroups = (d: ReportResponse, n: number): ReportResponse => {
    const list = d.report.summary.overlap.list.slice(0, n)
    return { ...d, report: { ...d.report, summary: { ...d.report.summary, overlap: { ...d.report.summary.overlap, groups: n, list, open: { ...d.report.summary.overlap.open, groups: n, list } } } } }
  }

  it("three groups: the last link reads Review the 3 groups and opens the list with three Decide links to /clusters/{id}", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(text(panel(c))).not.toContain("See the overlapping ideas")
    const link = lastLink(c, "Review the 3 groups")!
    expect(link).toBeDefined()
    click(link)
    const dlg = dialog()!
    expect(text(dlg)).toContain("3 overlap groups")
    const decide = [...dlg.querySelectorAll("a")].filter((a) => text(a) === "Decide")
    expect(decide.map((a) => a.getAttribute("href"))).toEqual(d.report.summary.overlap.list.map((g) => `/clusters/${g.id}`))
  })

  it("one group only: the link goes straight to that group's page", () => {
    const d = withGroups(data(), 1)
    const c = render(<ReportView data={d} tenant={es2} />)
    const link = lastLink(c, "Review the group")!
    expect(link.tagName).toBe("A")
    expect(link.getAttribute("href")).toBe(`/clusters/${d.report.summary.overlap.list[0].id}`)
  })

  it("overlap-filtered table: a heading per group with Review this group, each idea under its own group", () => {
    const d = data()
    const c = render(<ReportView data={d} tenant={es2} />)
    click([...c.querySelectorAll("input[type=checkbox]")].find((i) => text(i.parentElement!).includes("Overlapping only"))!)
    for (const g of d.report.summary.overlap.list) {
      const body = c.querySelector(`[data-overlap-group="${g.id}"]`)!
      expect(body).not.toBeNull()
      expect(text(body.querySelector("[data-group-name]")!)).toBe(g.title)
      const review = [...body.querySelectorAll("a")].find((a) => text(a) === "Review this group")!
      expect(review.getAttribute("href")).toBe(`/clusters/${g.id}`)
      const shown = [...body.querySelectorAll("[data-report-idea]")].map((r) => r.getAttribute("data-report-idea")).sort()
      expect(shown).toEqual(g.memberIds.filter((id) => d.report.ideas.some((i) => i.id === id)).sort())
    }
    // No overlapping idea appears outside a group.
    expect(c.querySelectorAll("[data-report-idea]").length).toBe(c.querySelectorAll("[data-overlap-group] [data-report-idea]").length)
  })

  it("uspto, doc and dow keep the old link and the office-grouped table", async () => {
    const { uspto } = await import("@/lib/tenant/uspto")
    const { doc } = await import("@/lib/tenant/doc")
    const { dow } = await import("@/lib/tenant/dow")
    for (const t of [uspto, doc, dow]) {
      const c = render(<ReportView data={data()} tenant={t} />)
      expect(text(panel(c))).toContain("See the overlapping ideas")
      expect(text(panel(c))).not.toContain("Review the")
      click([...c.querySelectorAll("input[type=checkbox]")].find((i) => text(i.parentElement!).includes("Overlapping only"))!)
      expect(c.querySelector("[data-overlap-group]")).toBeNull()
      expect(text(c)).not.toContain("Review this group")
    }
  })
})
