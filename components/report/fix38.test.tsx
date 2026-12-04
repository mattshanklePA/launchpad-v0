// FIX-38 (ES2): the risk bars add up, the Overlap panel counts only waiting groups.
import { describe, it, expect, vi } from "vitest"
import { act } from "react"
import { render } from "@/components/cockpit/test-utils"
import { ReportView } from "./report-view"
import { buildReportResponse, type ReportResponse } from "@/lib/portfolioReportApi"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}))

const NOW = Date.parse("2026-12-10T17:00:00Z")
const admin = { userId: "u", email: "a@es2.demo", name: "A", role: "admin", businessUnit: null, office: null, iat: 0, exp: 0 } as SessionClaims
const build = (subs: Submission[], tenant = es2): ReportResponse => {
  const r = buildReportResponse(subs, admin, tenant, null, NOW)
  if (r.status !== 200) throw new Error("no report")
  return r.body
}
const text = (el: Element) => el.textContent ?? ""
const panel = (c: HTMLElement, i: number) => [...c.querySelectorAll('[data-cockpit="measure-panel"]')][i]

/** The seed with the first look-alike group decided. */
function withDecided(decision: "keep_separate" | "consolidated", n = 1): { subs: Submission[]; ids: string[] } {
  const list = build(es2SeedSubmissions).report.summary.overlap.list.slice(0, n)
  const decided = new Map(list.flatMap((g) => g.memberIds.map((id) => [id, g.id] as const)))
  const subs = es2SeedSubmissions.map((s) =>
    decided.has(s.id)
      ? ({ ...s, formData: { ...s.formData, rationalization: { clusterId: decided.get(s.id), decision, decidedBy: "Avery Lang", decidedAt: "2026-12-04T15:00:00.000Z" } } } as unknown as Submission)
      : s,
  )
  return { subs, ids: list.map((g) => g.id) }
}

describe("FIX-38 #1: the risk bars add up", () => {
  it("adds a fourth bar, Not assessed yet, that makes the four bars sum to the total", () => {
    const d = build(es2SeedSubmissions)
    const { risk } = d.report.summary
    expect(risk.high + risk.medium + risk.low + risk.unassessed).toBe(risk.total)
    const c = render(<ReportView data={d} tenant={es2} />)
    const rows = [...panel(c, 0).querySelectorAll("li")].map(text)
    expect(rows).toHaveLength(4)
    expect(rows[3]).toBe(`Not assessed yet${risk.unassessed}`)
  })

  it("the bar opens the Every idea list filtered to Not assessed", () => {
    const d = build(es2SeedSubmissions)
    const c = render(<ReportView data={d} tenant={es2} />)
    const link = [...panel(c, 0).querySelectorAll("a")].find((a) => text(a) === "Not assessed yet")!
    act(() => void (link as HTMLElement).click())
    const select = [...c.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "unknown"))!
    expect(select.value).toBe("unknown")
  })

  it("doc: no fourth bar", () => {
    const c = render(<ReportView data={build(es2SeedSubmissions)} tenant={doc} />)
    expect([...panel(c, 0).querySelectorAll("li")]).toHaveLength(3)
  })
})

describe("FIX-38 #2: the Overlap panel counts only waiting groups", () => {
  it("counts every group while none is decided, with no decided line", () => {
    const d = build(es2SeedSubmissions)
    const o = d.report.summary.overlap
    expect(o.open.groups).toBe(o.groups)
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(c.querySelector("[data-overlap-decided]")).toBeNull()
  })

  it("one kept separate: the panel counts the rest, names the largest waiting group, and says 1 kept separate", () => {
    const { subs, ids } = withDecided("keep_separate")
    const d = build(subs)
    const o = d.report.summary.overlap
    expect(o.groups).toBe(3)
    expect(o.open.groups).toBe(2)
    expect(o.open.list.map((g) => g.id)).not.toContain(ids[0])
    expect(o.open.largest!.title).toBe(o.open.list[0].title)
    const c = render(<ReportView data={d} tenant={es2} />)
    const p = panel(c, 2)
    expect(text(p)).toContain(`Largest: ${o.open.list[0].title}`)
    expect(text(p)).toContain("See the 2 groups")
    expect(text(p)).toContain("Review the 2 groups")
    expect(text(p.querySelector("[data-overlap-decided]")!)).toBe("1 kept separate")
  })

  it("one kept separate and one combined", () => {
    const a = withDecided("keep_separate")
    const first = build(es2SeedSubmissions).report.summary.overlap.list
    const second = new Set(first[1].memberIds)
    const subs = a.subs.map((s) =>
      second.has(s.id)
        ? ({ ...s, formData: { ...s.formData, rationalization: { clusterId: first[1].id, decision: "consolidated", decidedBy: "A", decidedAt: "2026-12-04T15:00:00.000Z" } } } as unknown as Submission)
        : s,
    )
    const d = build(subs)
    expect(d.report.summary.overlap.open.groups).toBe(1)
    const c = render(<ReportView data={d} tenant={es2} />)
    expect(text(panel(c, 2).querySelector("[data-overlap-decided]")!)).toBe("1 kept separate, 1 combined")
    expect(text(panel(c, 2))).toContain("Review the group")
  })

  it("the needs-a-leader table still lists only waiting groups", () => {
    const { subs, ids } = withDecided("keep_separate")
    const items = build(subs).report.needsLeader.items
    expect(items.filter((i) => i.kind === "overlap").map((i) => i.id)).not.toContain(ids[0])
  })

  it("doc: the overlap figures are unchanged by a decided group", () => {
    const { subs } = withDecided("keep_separate")
    const c = render(<ReportView data={build(subs)} tenant={doc} />)
    expect(c.querySelector("[data-overlap-decided]")).toBeNull()
    expect(text(panel(c, 2))).toContain("3 groups")
  })
})
