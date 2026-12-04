// FIX-26: a group is never narrower than the columns inside it need.
import { describe, it, expect, afterEach, vi } from "vitest"
import { InvestmentBoard, groupLayout, COLUMN_GAP, EMPTY_COLUMN_WIDTH, FULL_COLUMN_MIN } from "./investment-board"
import { getTenant } from "@/lib/tenant"
import type { Submission } from "@/lib/submissions"
import { render } from "@/components/cockpit/test-utils"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

// The walk: Decide 12; Find 0, 0, 0; Get 1, 0; Prove and field 0, 0.
const WALK = [[12], [0, 0, 0], [1, 0], [0, 0]]

describe("FIX-26 group layout", () => {
  it("each group's minimum width covers its columns plus the gaps", () => {
    for (const counts of WALK) {
      const need = counts.reduce((sum, c) => sum + (c > 0 ? FULL_COLUMN_MIN : EMPTY_COLUMN_WIDTH), 0) + COLUMN_GAP * (counts.length - 1)
      expect(groupLayout(counts).minWidth).toBeGreaterThanOrEqual(need)
    }
  })
  it("Find's three empty columns need at least 232 pixels", () => {
    expect(groupLayout([0, 0, 0]).minWidth).toBeGreaterThanOrEqual(232)
  })
  it("a group with cards grows; an all-empty group barely does", () => {
    expect(groupLayout([12]).grow).toBeGreaterThan(groupLayout([0, 0, 0]).grow)
  })
})

describe("FIX-26 rendered groups", () => {
  const ideas = [] as Submission[]
  const viewer = { role: "admin" as const, email: "a@example.test", name: "Ada" }
  it("ES2 sets a minimum width on every group and never lets one shrink", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const el = render(<InvestmentBoard submissions={ideas} viewer={viewer} now="2026-12-02T15:00:00.000Z" />)
    const groups = Array.from(el.querySelectorAll<HTMLElement>("section[data-phase]"))
    expect(groups.length).toBe(4)
    for (const g of groups) {
      expect(parseFloat(g.style.minWidth)).toBeGreaterThan(0)
      expect(g.style.flexShrink).toBe("0")
    }
  })
  it("uspto, doc and dow keep the board off", () => {
    for (const t of ["uspto", "doc", "dow"]) {
      process.env.NEXT_PUBLIC_TENANT = t
      expect(getTenant().features.investmentBoard).not.toBe(true)
    }
    process.env.NEXT_PUBLIC_TENANT = "es2"
    expect(getTenant().features.investmentBoard).toBe(true)
  })
})
