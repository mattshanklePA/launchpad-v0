import { describe, it, expect, afterEach, vi } from "vitest"
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { initialFormData, type FormData } from "@/lib/steps"
import { getSubmissionReadiness } from "@/lib/submissionReadiness"
import { getTenant } from "@/lib/tenant"

const setCurrentStep = vi.fn()
const setFormData = vi.fn()
const mockUseForm = vi.fn()

const push = vi.fn()
const toast = vi.fn()
const resetForm = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }))
vi.mock("@/context/form-context", () => ({
  useForm: () => mockUseForm(),
}))

import { Step10ReviewSubmit } from "@/components/steps/step-10-review-submit"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  if (root) act(() => root!.unmount())
  if (container) container.remove()
  container = null
  root = null
  mockUseForm.mockReset()
  setCurrentStep.mockReset()
  setFormData.mockReset()
})

function render(ui: ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
  return container
}

function buttonNamed(el: HTMLElement, text: string): HTMLButtonElement {
  const match = Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text))
  if (!match) throw new Error(`no button containing "${text}"`)
  return match as HTMLButtonElement
}

function click(b: HTMLElement) {
  act(() => b.dispatchEvent(new MouseEvent("click", { bubbles: true })))
}

// A submission with every gate field filled in — the base every scenario
// below overrides just the piece it's testing.
const COMPLETE: FormData = {
  ...initialFormData,
  submitterName: "Jane Doe",
  submitterEmail: "jane@example.gov",
  submitterRole: "role-a",
  submitterOffice: "unit-a",
  coreProblem: "Contract closeout files are checked by hand.",
  affectedBusinessUnits: ["unit-a"],
  targetAudience: "audience-a",
  impactedUsersCount: "50_500",
  targetUserContext: "Contract specialists at field offices.",
  proposedSolution: "An anomaly model flags likely-incomplete files.",
  userValue: "Fewer files reopened after audit.",
  businessValue: "Fewer audit findings per quarter.",
  useCaseTitle: "AI-Assisted Closeout Review",
  useCaseDescription: "Flags incomplete contract closeout files before archiving.",
  isWithheld: "no",
}

function mount(overrides: Partial<FormData>) {
  const formData = { ...COMPLETE, ...overrides }
  mockUseForm.mockReturnValue({ formData, setCurrentStep, setFormData })
  return { formData, el: render(<Step10ReviewSubmit />) }
}

describe("Step10ReviewSubmit — vetting readiness + submit gate (RD-2)", () => {
  it("disables Submit and renders the one missing item first, tagged required, when one deterministic item is missing", () => {
    const { el } = mount({ readinessScore: "ready", useCaseDescription: "" })

    const submit = buttonNamed(el, "Submit for Vetting")
    expect(submit.disabled).toBe(true)

    // The missing item's message appears, immediately followed by a
    // "required" tag, ahead of the rest of the card's content.
    const idx = el.textContent!.indexOf("Idea description")
    expect(idx).toBeGreaterThan(-1)
    expect(el.textContent!.slice(idx, idx + 60)).toContain("required")
  })

  it("enables Submit and shows the 'submit now' hint when nothing is missing but the verdict is needs_work", () => {
    const { el, formData } = mount({
      readinessScore: "needs_work",
      readinessSummary: "The problem is grounded but benefit isn't quantified.",
      executiveSummary: "An anomaly model would flag incomplete files.",
      readinessFindings: [],
    })

    expect(getSubmissionReadiness(formData).canSubmit).toBe(true)
    const submit = buttonNamed(el, "Submit for Vetting")
    expect(submit.disabled).toBe(false)
    expect(el.textContent).toContain("You can submit now. Expect a request for the missing answers.")
  })

  // Renamed from "shows 'N of M checks passed'": the deterministic count is
  // required-field completeness, not Plumb's quality verdict, and printing it
  // as "checks passed" directly above a NEEDS WORK verdict read as a
  // contradiction (issue #213 item 4).
  it("shows 'N of M required fields complete' matching getSubmissionReadiness", () => {
    const { el, formData } = mount({ readinessScore: "ready" })
    const readiness = getSubmissionReadiness(formData)
    const passed = readiness.totalChecks - readiness.missing.length
    expect(el.textContent).toContain(`${passed} of ${readiness.totalChecks} required fields complete`)
  })

  // Item 3: composing ReadinessResult inside this card used to duplicate the
  // verdict pill, the verdict sentence, and the Re-assess control — each
  // should appear exactly once now that ReadinessResult renders with
  // chrome={false} here.
  it("renders the verdict pill and a Re-assess control exactly once after an assessment", () => {
    const { el } = mount({
      readinessScore: "needs_work",
      readinessSummary: "The problem is grounded but benefit isn't quantified.",
      executiveSummary: "An anomaly model would flag incomplete files.",
      readinessFindings: [],
    })

    const needsWorkNodes = Array.from(el.querySelectorAll("span")).filter((n) => n.textContent === "Needs work")
    expect(needsWorkNodes.length).toBe(1)

    const reassessButtons = Array.from(el.querySelectorAll("button")).filter((b) => /re-assess/i.test(b.textContent || ""))
    expect(reassessButtons.length).toBe(1)
    expect(reassessButtons[0].textContent).toContain("Re-assess")
  })

  // RD-8 (issue #218): Plumb's "needs_work" verdict is a QUALITY read, not a
  // completeness one — the COMPLETE fixture has nothing deterministically
  // missing, so showing "Close the items below, then submit." claimed a
  // blocker that doesn't exist. The heading (and its suggestion-count
  // subline) must say so only when the deterministic gate is actually clear;
  // it still reads "Close the items below, then submit." when something
  // required really is missing.
  it("says nothing is blocking submission when Plumb reads needs_work but the deterministic gate is clear", () => {
    const { el } = mount({
      readinessScore: "needs_work",
      readinessSummary: "The problem is grounded but benefit isn't quantified.",
      executiveSummary: "An anomaly model would flag incomplete files.",
      readinessFindings: [{ step: 3, message: "Quantify the expected benefit." }],
    })

    expect(el.textContent).toContain("Nothing is blocking submission.")
    expect(el.textContent).not.toContain("Close the items below, then submit.")
    // The assistant's name is tenant copy (Scout on uspto/dow, Plumb on doc/es2).
    expect(el.textContent).toContain(`${getTenant().assistantName} has 1 suggestion. You can act on it or submit as-is.`)
  })

  it("keeps 'Close the items below, then submit.' when Plumb reads needs_work and something required is actually missing", () => {
    const { el } = mount({
      readinessScore: "needs_work",
      useCaseDescription: "",
      readinessSummary: "The problem is grounded but benefit isn't quantified.",
      executiveSummary: "An anomaly model would flag incomplete files.",
      readinessFindings: [],
    })

    expect(el.textContent).toContain("Close the items below, then submit.")
    expect(el.textContent).not.toContain("Nothing is blocking submission.")
  })

  it("renders the optional Technical Constraints step as 'Optional', muted, with no warning icon, when untouched", () => {
    const { el } = mount({ readinessScore: "ready" })

    const row = Array.from(el.querySelectorAll("span")).find((n) => n.textContent === "Step 4 · Technical Constraints")!
    const rowContainer = row.parentElement!
    expect(rowContainer.textContent).toContain("Optional")
    expect(rowContainer.textContent).not.toContain("Not started")
    expect(rowContainer.querySelector("svg.lucide-alert-circle")).toBeNull()
  })

  it("keeps the recap rows collapsed by default and expands one on click", () => {
    const { el } = mount({ readinessScore: "ready" })

    expect(el.textContent).not.toContain("Contract closeout files are checked by hand.")

    const expandButtons = Array.from(el.querySelectorAll<HTMLButtonElement>('button[aria-label^="Expand Step"]'))
    expect(expandButtons.length).toBeGreaterThan(0)
    const step2Expand = expandButtons.find((b) => b.getAttribute("aria-label") === "Expand Step 2 details")!
    click(step2Expand)

    expect(el.textContent).toContain("Contract closeout files are checked by hand.")
  })
})

// FIX-8 (#384): a send the server did not store must say so and keep the draft.
describe("Step10ReviewSubmit — failed send", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    push.mockReset()
    toast.mockReset()
    resetForm.mockReset()
  })

  it("shows a failure line, keeps the draft and stays put when the server write fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }))
    vi.spyOn(console, "error").mockImplementation(() => {})
    const formData = { ...COMPLETE, readinessScore: "ready" as const }
    mockUseForm.mockReturnValue({ formData, setCurrentStep, setFormData, resetForm })
    const el = render(<Step10ReviewSubmit />)

    await act(async () => {
      buttonNamed(el, "Submit for Vetting").dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600))
    })

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", title: "Submission failed" }))
    expect(resetForm).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(setCurrentStep).not.toHaveBeenCalled()
  })
})
