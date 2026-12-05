// FIX-20: board cards are compact (ES2 only: the board renders only where features.investmentBoard is on).

import { describe, it, expect, afterEach, vi } from "vitest"
import { InvestmentBoard } from "./investment-board"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import { render } from "@/components/cockpit/test-utils"

vi.mock("@/app/admin/compare-actions", () => ({ compareSubmissions: vi.fn() }))
vi.mock("@/app/next-step-actions", () => ({ getNextStepAdvice: vi.fn() }))

const NOW = "2026-12-02T15:00:00.000Z"
const P = { name: "Pat", email: "pat@example.test" }
const prev = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

const LONG = "Training Readiness Gap Prediction By Unit With A Very Long Title That Goes On And On And On Across Many Words"
function idea(track: "to_decide" | "build_in_house"): Submission {
  const nextStep = {
    track, owner: null, milestone: { text: "Kickoff", due: "2026-12-20" }, revisitOn: null, reason: "", stepsDone: ["a"], blocked: null,
    decidedBy: P, decidedAt: "2026-11-20T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z", suggested: null,
    history: [{ at: "2026-11-20T15:00:00.000Z", by: P, from: null, to: track, reason: "" }],
  }
  return {
    id: `x-${track}`, submittedAt: "2026-11-01T00:00:00.000Z", status: "approved", statusChangedAt: "2026-11-10T15:00:00.000Z",
    formData: { ...initialFormData, useCaseTitle: LONG, submitterOffice: "atr", readinessScore: "ready", nextStep } as unknown as FormData,
  } as Submission
}

function card(track: "to_decide" | "build_in_house") {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  const el = render(<InvestmentBoard submissions={[idea(track)]} viewer={{ role: "admin" }} now={NOW} />)
  return el.querySelector('[data-testid="board-card"]') as HTMLElement
}

describe("FIX-20: compact board cards", () => {
  it("prints the office's short code and the risk on one line, and not the full office name", () => {
    const c = card("to_decide")
    expect((c.querySelector('[data-card="office-risk"]') as HTMLElement).textContent).toMatch(/^AT&R · \S+/)
    expect(c.textContent).not.toContain("Acquisition, Training and Readiness")
  })

  it("limits the title to three lines (FIX-50; MOCK-1 had two) and keeps the full title on hover", () => {
    const p = card("to_decide").querySelector('[data-card="title"]') as HTMLElement
    expect(p.textContent).toBe(LONG)
    expect(p.getAttribute("title")).toBe(LONG)
    expect(p.className).toContain("line-clamp-3")
  })

  it("MOCK-1: office and risk on one line; health tag and days in step on the next; the next thing last", () => {
    const c = card("build_in_house")
    const line = c.querySelector('[data-card="health-day"]') as HTMLElement
    expect(line.querySelector('[data-cockpit="square-tag"]')).not.toBeNull()
    expect(line.textContent).toMatch(/\d+ days/)
    expect((c.querySelector('[data-card="office-risk"]') as HTMLElement).textContent).not.toMatch(/\d+ days/)
    expect(c.querySelector('[data-card="next"]')).not.toBeNull()
  })
})
