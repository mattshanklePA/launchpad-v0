// FIX-21: typing on the free-text steps never loses a letter, no USPTO example
// on the ES2 form, and the send area asks once.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { initialFormData, type FormData } from "@/lib/steps"
import { DRAFT_FORM_KEY_BASE, scopedDraftKey } from "@/lib/draftStorage"

const push = vi.fn()
const toast = vi.fn()
const saveSubmission = vi.fn(async (d: FormData) => ({ id: "s1", formData: d }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }))
vi.mock("@/lib/submissions", () => ({ saveSubmission: (d: FormData) => saveSubmission(d) }))
vi.mock("@/app/actions", () => ({
  assessReadiness: vi.fn(),
  suggestIdeaOverview: vi.fn(async () => ({})),
  validateAndRefineInput: vi.fn(),
}))
vi.mock("@/components/launchpad/chat-panel", () => ({ AIdChatPanel: () => null }))

import { FormProvider, useForm } from "@/context/form-context"
import { Step3SolutionBenefits } from "@/components/steps/step-3-solution-benefits"
import { Step3ProblemAndUsers } from "@/components/steps/step-3-problem-and-users"
import { Step2UseCaseOverview } from "@/components/steps/step-2-use-case-overview"
import { Step10ReviewSubmit } from "@/components/steps/step-10-review-submit"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null
const prevTenant = process.env.NEXT_PUBLIC_TENANT

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  if (container) container.remove()
  container = null
  root = null
  vi.useRealTimers()
  if (prevTenant === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prevTenant
  saveSubmission.mockClear()
})

function render(ui: ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
  return container
}

// Types into a React-controlled field the way a browser does: set the value,
// then fire the input event. No await between calls, so no render in between.
function setValue(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value)
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

let latest: FormData | null = null
function Probe() {
  latest = useForm().formData
  return null
}

const SENTENCE =
  "An assistant drafts the contract file checklist, affects every reviewer, gives specialists guidance and saves a person an hour of work each day, "
const BURST = SENTENCE.repeat(2).slice(0, 200)

describe("FIX-21 typing", () => {
  it("keeps all 200 letters of a burst on step 3's solution field, and the form has them after the pause", () => {
    vi.useFakeTimers()
    render(
      <FormProvider>
        <Step3SolutionBenefits />
        <Probe />
      </FormProvider>,
    )
    const field = container!.querySelector("#proposedSolution") as HTMLTextAreaElement
    expect(BURST.length).toBe(200)
    act(() => {
      for (let i = 1; i <= BURST.length; i++) setValue(field, BURST.slice(0, i))
    })
    expect(field.value).toBe(BURST)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(field.value).toBe(BURST)
    expect(latest!.proposedSolution).toBe(BURST)
  })

  it("pushes the text to the form when the field loses focus, before any pause", () => {
    vi.useFakeTimers()
    render(
      <FormProvider>
        <Step3SolutionBenefits />
        <Probe />
      </FormProvider>,
    )
    const field = container!.querySelector("#userValue") as HTMLTextAreaElement
    act(() => setValue(field, "Specialists finish sooner"))
    act(() => {
      field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })
    expect(latest!.userValue).toBe("Specialists finish sooner")
  })

  it("pushes the text to the form when the step goes away mid-pause", () => {
    vi.useFakeTimers()
    render(
      <FormProvider>
        <Step3SolutionBenefits />
        <Probe />
      </FormProvider>,
    )
    const field = container!.querySelector("#businessValue") as HTMLTextAreaElement
    act(() => setValue(field, "Fewer findings"))
    act(() => root!.render(<FormProvider><Probe /></FormProvider>))
    // A fresh provider reads the saved draft, so the text must have been saved too.
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, undefined)) ?? "{}").businessValue).toBe("Fewer findings")
  })

  it("does not write the draft to local storage on every keystroke", () => {
    vi.useFakeTimers()
    render(
      <FormProvider>
        <Step3SolutionBenefits />
      </FormProvider>,
    )
    const field = container!.querySelector("#proposedSolution") as HTMLTextAreaElement
    const spy = vi.spyOn(Storage.prototype, "setItem")
    act(() => {
      for (let i = 1; i <= BURST.length; i++) setValue(field, BURST.slice(0, i))
    })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    const draftWrites = spy.mock.calls.length
    spy.mockRestore()
    expect(draftWrites).toBeLessThanOrEqual(3)
  })

  it("step 2's core problem keeps a burst the same way", () => {
    vi.useFakeTimers()
    render(
      <FormProvider>
        <Step3ProblemAndUsers />
        <Probe />
      </FormProvider>,
    )
    const field = container!.querySelector("#coreProblem") as HTMLTextAreaElement
    act(() => {
      for (let i = 1; i <= BURST.length; i++) setValue(field, BURST.slice(0, i))
    })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(field.value).toBe(BURST)
    expect(latest!.coreProblem).toBe(BURST)
  })
})

describe("FIX-21 placeholder", () => {
  function titlePlaceholder() {
    render(
      <FormProvider>
        <Step2UseCaseOverview />
      </FormProvider>,
    )
    return (container!.querySelector("#useCaseTitle") as HTMLInputElement).placeholder
  }
  it("ES2's title placeholder is its own", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const p = titlePlaceholder()
    expect(p).not.toContain("Prior Art")
    expect(p).toBe("A short, specific name, like Contract File Completeness Check")
  })
  it.each(["uspto", "doc", "dow"])("%s keeps the original", (t) => {
    process.env.NEXT_PUBLIC_TENANT = t
    expect(titlePlaceholder()).toContain("Prior Art")
  })
})

describe("FIX-21 send area", () => {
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
    useCaseTitle: "Closeout Review",
    useCaseDescription: "Flags incomplete contract closeout files before archiving.",
    isWithheld: "no",
    readinessScore: "ready",
  }
  function mountSend() {
    localStorage.setItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, undefined), JSON.stringify(COMPLETE))
    return render(
      <FormProvider>
        <Step10ReviewSubmit />
      </FormProvider>,
    )
  }
  const button = (el: HTMLElement, text: string) =>
    Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement

  it("ES2 shows no Route to control, and Submit for Vetting submits routed to governance", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const el = mountSend()
    expect(el.textContent).not.toContain("Route to")
    expect(el.textContent).not.toContain("Save as Draft (continue later)")
    expect(button(el, "Save as draft")).toBeTruthy()
    await act(async () => {
      button(el, "Submit for Vetting").click()
    })
    expect(saveSubmission).toHaveBeenCalledTimes(1)
    expect(saveSubmission.mock.calls[0][0].routeTo).toEqual(["governance"])
  })

  it("the other sites still show Route to", () => {
    process.env.NEXT_PUBLIC_TENANT = "uspto"
    const el = mountSend()
    expect(el.textContent).toContain("Route to")
  })
})
