// FIX-29: board columns share their phase as the mock shows; Status gets Download PDF (ES2).
import { describe, it, expect, afterEach, vi } from "vitest"
import { act } from "react"
import { InvestmentBoard } from "./investment-board"
import { getTenant } from "@/lib/tenant"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import { render } from "@/components/cockpit/test-utils"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-04T15:00:00.000Z"
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})
const viewer = { role: "admin" as const, email: "a@example.test", name: "Ada" }
const one = {
  id: "a", submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
  formData: { ...initialFormData, useCaseTitle: "Idea a", submitterOffice: "atr", readinessScore: "ready" } as unknown as FormData,
} as Submission
const board = (extra = {}) => { process.env.NEXT_PUBLIC_TENANT = "es2"; return render(<InvestmentBoard submissions={[one]} viewer={viewer} now={NOW} {...extra} />) }
const px = (v: string) => (v.endsWith("px") ? parseFloat(v) : null)

describe("FIX-29 column layout", () => {
  it("every column in a phase has the same flex share and no fixed width under 100px", () => {
    const el = board()
    for (const section of Array.from(el.querySelectorAll("section[data-phase]"))) {
      const cols = Array.from(section.querySelectorAll<HTMLElement>("[data-well]"))
      expect(cols.length).toBeGreaterThan(0)
      expect(new Set(cols.map((c) => `${c.style.flexGrow}/${c.style.flexShrink}`)).size).toBe(1)
      for (const c of cols) {
        expect(c.style.flexGrow).toBe("1")
        expect(c.style.flexShrink).toBe("1")
        for (const v of [c.style.flexBasis, c.style.width, c.style.minWidth]) {
          const n = px(v)
          if (n !== null && n > 0) expect(n).toBeGreaterThanOrEqual(100)
        }
        expect(px(c.style.flexBasis) ?? 0).toBe(0)
      }
    }
  })
  it("phases share the board 1, 3, 2, 2 with no minimum of their own", () => {
    const el = board()
    const s = Array.from(el.querySelectorAll<HTMLElement>("section[data-phase]"))
    expect(s.map((x) => x.style.flexGrow)).toEqual(["1", "3", "2", "2"])
    for (const x of s) expect(px(x.style.minWidth) ?? 0).toBe(0)
  })
  it("the name and count stay inside the column on one line", () => {
    const el = board()
    for (const head of Array.from(el.querySelectorAll<HTMLElement>("[data-column-head]"))) {
      expect(head.className).toContain("whitespace-nowrap")
      expect(head.firstElementChild!.className).toContain("truncate")
      expect(head.lastElementChild!.className).toContain("shrink-0")
    }
  })
  it("the board keeps its 1360px minimum and scrolls sideways inside its own area", () => {
    const el = board()
    expect(el.querySelector('[data-testid="board-scroll"]')!.className).toContain("overflow-x-auto")
    expect((el.querySelector('[data-testid="board-scroll"]')!.firstElementChild as HTMLElement).style.minWidth).toBe("1360px")
  })
  it("uspto, doc and dow do not render the board", () => {
    for (const t of ["uspto", "doc", "dow"]) {
      process.env.NEXT_PUBLIC_TENANT = t
      expect(getTenant().features.investmentBoard).not.toBe(true)
    }
  })
})

describe("FIX-29 Status Download PDF", () => {
  it("shows Download PDF beside Download CSV and hands the PDF over on click", async () => {
    const onDownloadPdf = vi.fn()
    const el = board({ onDownloadPdf })
    const status = Array.from(el.querySelectorAll('[role="tab"]')).find((t) => t.textContent === "Status") as HTMLElement
    act(() => status.click())
    const btns = Array.from(el.querySelectorAll("button"))
    const csv = btns.find((b) => b.textContent === "Download CSV")!
    const pdf = btns.find((b) => b.textContent === "Download PDF")!
    expect(pdf.parentElement).toBe(csv.parentElement)
    act(() => pdf.click())
    expect(onDownloadPdf).toHaveBeenCalledTimes(1)
    const arg = onDownloadPdf.mock.calls[0][0]
    expect(arg.officeHeader[0]).toBe("Office")
    expect(arg.byTrackHeading).toBe("By next step")
    expect(arg.attentionHeading).toBe("Needs your attention")
    expect(arg.officeHeading).toBe("By office")
  })
})
