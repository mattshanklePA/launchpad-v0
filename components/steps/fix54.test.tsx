// FIX-54: a draft loaded with Continue is sent as the same record, now "submitted".
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import type { FormData } from "@/lib/steps"
import { DRAFT_FORM_KEY_BASE, scopedDraftKey } from "@/lib/draftStorage"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { writeRecordAsDraft } from "@/lib/serverDraftResume"

const push = vi.fn()
const saveSubmission = vi.fn(async (d: FormData) => ({ id: d.draftId as string, formData: d }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock("@/lib/submissions", () => ({ saveSubmission: (d: FormData) => saveSubmission(d) }))
vi.mock("@/app/actions", () => ({ assessReadiness: vi.fn(), suggestIdeaOverview: vi.fn(), validateAndRefineInput: vi.fn() }))
vi.mock("@/components/launchpad/chat-panel", () => ({ AIdChatPanel: () => null }))

import { FormProvider } from "@/context/form-context"
import { Step10ReviewSubmit } from "@/components/steps/step-10-review-submit"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const draft = es2SeedSubmissions.find((s) => s.id === "es2-atr-guidance-briefs-draft")!
const prevTenant = process.env.NEXT_PUBLIC_TENANT
let container: HTMLDivElement | null = null
let root: Root | null = null

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  process.env.NEXT_PUBLIC_TENANT = "es2"
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  container = null
  root = null
  vi.useRealTimers()
  if (prevTenant === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prevTenant
  saveSubmission.mockClear()
})

function mount() {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() =>
    root!.render(
      <FormProvider>
        <Step10ReviewSubmit />
      </FormProvider>,
    ),
  )
  return container
}
const button = (el: HTMLElement, text: string) =>
  Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement

describe("FIX-54 sending the loaded draft", () => {
  it("posts the record's own id with status submitted", async () => {
    writeRecordAsDraft(draft, undefined)
    // The Assess run is what is left; take its answer as given.
    const key = scopedDraftKey(DRAFT_FORM_KEY_BASE, undefined)
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), readinessScore: "ready" }))
    const el = mount()
    await act(async () => {
      button(el, "Submit for Vetting").click()
    })
    expect(saveSubmission).toHaveBeenCalledTimes(1)
    const sent = saveSubmission.mock.calls[0][0]
    expect(sent.draftId).toBe("es2-atr-guidance-briefs-draft")
    expect(sent.reviewStatus).toBe("submitted")
    expect(sent.useCaseTitle).toBe("AI-Drafted Briefs for New Guidance")
  })

  it("leaves a normal new idea's status alone (no status added)", async () => {
    writeRecordAsDraft({ ...draft, formData: { ...draft.formData, reviewStatus: undefined } }, undefined)
    const key = scopedDraftKey(DRAFT_FORM_KEY_BASE, undefined)
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), readinessScore: "ready" }))
    const el = mount()
    await act(async () => {
      button(el, "Submit for Vetting").click()
    })
    expect(saveSubmission.mock.calls[0][0].reviewStatus).toBeUndefined()
  })
})
