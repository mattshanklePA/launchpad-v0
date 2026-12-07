// FIX-54: Continue on My work. A saved draft record is loaded into this browser's
// draft for the signed-in user, at the last step, and sent as the same record.
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { DRAFT_FORM_KEY_BASE, DRAFT_STEP_KEY_BASE, scopedDraftKey } from "@/lib/draftStorage"
import { canContinueDraft, writeRecordAsDraft } from "@/lib/serverDraftResume"
import { authorizeWrite } from "@/lib/serverAccess"
import { supabaseStore } from "@/lib/adapters/default/supabaseStore"
import { setCachedSubmissions } from "@/lib/dataCache"
import type { Submission } from "@/lib/submissions"

const DRAFT_ID = "es2-atr-guidance-briefs-draft"
const draft = es2SeedSubmissions.find((s) => s.id === DRAFT_ID) as Submission
const on = { ...es2, features: { ...es2.features, serverDraftResume: true } }
const off = { ...es2, features: { ...es2.features, serverDraftResume: false } }
const DANA = "dana.whitfield@es2.demo"

describe("the switch", () => {
  it("is on for ES2 and missing (off) everywhere else", () => {
    expect(es2.features.serverDraftResume).toBe(true)
    expect(doc.features.serverDraftResume).toBeUndefined()
  })
})

describe("canContinueDraft", () => {
  it("is true for the owner on their own draft with the switch on", () => {
    expect(canContinueDraft(draft, DANA, on)).toBe(true)
    expect(canContinueDraft(draft, "Dana.Whitfield@es2.demo", on)).toBe(true)
  })
  it("is false for anyone else", () => {
    expect(canContinueDraft(draft, "alan.brooks@es2.demo", on)).toBe(false)
    expect(canContinueDraft(draft, "", on)).toBe(false)
    expect(canContinueDraft(draft, undefined, on)).toBe(false)
  })
  it("is false with the switch off or missing", () => {
    expect(canContinueDraft(draft, DANA, off)).toBe(false)
    expect(canContinueDraft(draft, DANA, doc)).toBe(false)
  })
  it("is false once the record is not a draft", () => {
    const sent = { ...draft, formData: { ...draft.formData, reviewStatus: "submitted" as const } }
    expect(canContinueDraft(sent, DANA, on)).toBe(false)
  })
})

describe("writeRecordAsDraft", () => {
  beforeEach(() => localStorage.clear())

  it("writes the record's form data with draftId set to its id, under the user's scoped keys, at the last step", () => {
    writeRecordAsDraft(draft, "user-dana")
    const form = JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"))!)
    expect(form.draftId).toBe(DRAFT_ID)
    expect(form.useCaseTitle).toBe("AI-Drafted Briefs for New Guidance")
    expect(form.coreProblem).toBe(draft.formData.coreProblem)
    expect(localStorage.getItem(scopedDraftKey(DRAFT_STEP_KEY_BASE, "user-dana"))).toBe("6")
  })

  it("leaves riskPlainReason out of the form data, and changes no other field", () => {
    const withReason = { ...draft, formData: { ...draft.formData, riskPlainReason: "Not assessed yet; a reviewer has not answered the risk questions." } } as unknown as Submission
    writeRecordAsDraft(withReason, "user-dana")
    const form = JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"))!)
    expect("riskPlainReason" in form).toBe(false)
    expect(form.useCaseTitle).toBe("AI-Drafted Briefs for New Guidance")
    expect(form.coreProblem).toBe(draft.formData.coreProblem)
    expect(form.draftId).toBe(DRAFT_ID)
  })

  it("replaces whatever draft the browser held for that user, and leaves another user's alone", () => {
    localStorage.setItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"), JSON.stringify({ useCaseTitle: "A new idea I started", draftId: "other" }))
    localStorage.setItem(scopedDraftKey(DRAFT_STEP_KEY_BASE, "user-dana"), "3")
    localStorage.setItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-alan"), JSON.stringify({ useCaseTitle: "Alan's" }))
    writeRecordAsDraft(draft, "user-dana")
    const form = JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"))!)
    expect(form.useCaseTitle).toBe("AI-Drafted Briefs for New Guidance")
    expect(form.draftId).toBe(DRAFT_ID)
    expect(localStorage.getItem(scopedDraftKey(DRAFT_STEP_KEY_BASE, "user-dana"))).toBe("6")
    expect(JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-alan"))!).useCaseTitle).toBe("Alan's")
  })
})

describe("sending the loaded draft sends the same record", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("the server lets the owner move their own draft to submitted, routed to the office reviewer", () => {
    const stored = { ...draft, ownerEmail: DANA, businessUnit: "atr", office: "acws" } as Submission
    const incoming = { ...draft.formData, readinessScore: "ready", routeTo: ["governance"], reviewStatus: "submitted" }
    const session = { userId: "u", email: DANA, name: "Dana Whitfield", role: "submitter", businessUnit: "atr", loggedInAt: "" } as never
    const r = authorizeWrite({
      session, existing: stored, formData: incoming as never, now: "2026-12-07T15:00:00Z",
      bureauTier: true, alreadyHave: false, reviewerDecides: false, departmentFinalApproval: false,
      reviewerForUnit: () => ({ name: "Alan Brooks", email: "alan.brooks@es2.demo" }),
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.formData.reviewStatus).toBe("submitted")
      expect(r.formData.assignedReviewerEmail).toBe("alan.brooks@es2.demo")
    }
  })

  it("posts the draft's id once, and the cache keeps one record under it", async () => {
    setCachedSubmissions([{ id: DRAFT_ID, submittedAt: draft.submittedAt, formData: draft.formData as never }])
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal("fetch", fetchMock)
    const saved = await supabaseStore.saveSubmission({ ...draft.formData, draftId: DRAFT_ID, reviewStatus: "submitted" } as never)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(saved.id).toBe(DRAFT_ID)
    expect(body.id).toBe(DRAFT_ID)
    expect(body.formData.reviewStatus).toBe("submitted")
    expect(supabaseStore.getSubmissions().filter((s) => s.formData.useCaseTitle === "AI-Drafted Briefs for New Guidance")).toHaveLength(1)
    expect(supabaseStore.getSubmissions().find((s) => s.id === DRAFT_ID)?.formData.reviewStatus).toBe("submitted")
  })
})
