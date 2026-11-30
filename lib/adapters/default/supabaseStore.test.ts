import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { supabaseStore } from "@/lib/adapters/default/supabaseStore"
import { setCachedSubmissions, setCachedUsers } from "@/lib/dataCache"
import { initialFormData } from "@/lib/steps"

// Issue #268: after a successful submit the detail page reads the submissions
// cache synchronously. The new record must already be in it, or the page says
// "Submission not found" until a reload.
describe("supabaseStore.saveSubmission — cache", () => {
  beforeEach(() => {
    setCachedSubmissions([])
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const idea = {
    ...initialFormData,
    submitterEmail: "Jane@Example.gov",
    submitterOffice: "census",
    useCaseTitle: "Closeout file checker",
  }

  it("makes the saved record readable straight away, ahead of older ones", async () => {
    setCachedSubmissions([{ id: "old", submittedAt: "2026-01-01T00:00:00Z", formData: {} }])
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))

    const saved = await supabaseStore.saveSubmission(idea)
    const found = supabaseStore.getSubmissions().find((s) => s.id === saved.id)

    expect(found?.formData.useCaseTitle).toBe("Closeout file checker")
    expect(found?.ownerEmail).toBe("jane@example.gov")
    expect(found?.businessUnit).toBe("census")
    expect(supabaseStore.getSubmissions()[0].id).toBe(saved.id)
    expect(supabaseStore.getSubmissions().map((s) => s.id)).toContain("old")
  })

  // FIX-8 (#384): a failed server write used to be logged and then returned as if
  // it had saved, so the form cleared the draft and opened a sent page for an idea
  // that was never stored. It must throw so the caller can keep the draft.
  // FIX-9 (#388): the server picks the reviewer. A browser that sends one is refused.
  it("does not send an assigned reviewer, even when a reviewer is on file for the unit", async () => {
    setCachedUsers([{ id: "r", email: "r@x.gov", name: "Rita", role: "reviewer", businessUnit: "census", createdAt: "t" } as any])
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal("fetch", fetchMock)

    await supabaseStore.saveSubmission(idea)
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body).formData
    expect(sent).not.toHaveProperty("assignedReviewerName")
    expect(sent).not.toHaveProperty("assignedReviewerEmail")
  })

  it("shows the reviewer the server chose on the saved record", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, assignedReviewer: { name: "Rita", email: "r@x.gov" } }),
    }))
    const saved = await supabaseStore.saveSubmission(idea)
    const found = supabaseStore.getSubmissions().find((s) => s.id === saved.id)
    expect(found?.formData).toMatchObject({ assignedReviewerName: "Rita", assignedReviewerEmail: "r@x.gov" })
  })

  it("throws, and caches nothing, when the server rejects the write", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }))
    vi.spyOn(console, "error").mockImplementation(() => {})

    await expect(supabaseStore.saveSubmission(idea)).rejects.toThrow()
    expect(supabaseStore.getSubmissions()).toHaveLength(0)
  })

  it("throws, and caches nothing, when the request itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    vi.spyOn(console, "error").mockImplementation(() => {})

    await expect(supabaseStore.saveSubmission(idea)).rejects.toThrow()
    expect(supabaseStore.getSubmissions()).toHaveLength(0)
  })
})

// F4-4 (#305): the server stopped capping the list at 50 in Feature 1 (#231),
// but this read still cut it to 50. A 60-idea set must come back whole, or the
// home screen and the landing page disagree after a reset.
describe("supabaseStore.getSubmissions — no cap", () => {
  it("returns every cached submission, at 60 ideas", () => {
    const sixty = Array.from({ length: 60 }, (_, i) => ({
      id: `s-${i}`,
      submittedAt: "2026-01-01T00:00:00Z",
      formData: {},
    }))
    setCachedSubmissions(sixty)
    expect(supabaseStore.getSubmissions()).toHaveLength(60)
  })
})
