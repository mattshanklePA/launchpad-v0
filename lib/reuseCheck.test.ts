// F9-2a (#371): saving `reuseCheck`. Choice, ids and text come from the browser;
// titles and the time come from the server. Who may write it, and when.

import { describe, it, expect } from "vitest"
import { authorizeWrite } from "@/lib/serverAccess"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"
import type { ToolInUse } from "@/lib/tenant/types"

const NOW = "2026-11-10T12:00:00.000Z"
const tools: ToolInUse[] = [{ id: "t1", name: "Real Tool Name", office: "atr", since: "2026-01", whatItDoes: "x", matchWords: ["a"] }]
const approved: Submission = { id: "i1", submittedAt: "2026-01-01T00:00:00Z", status: "approved", formData: { useCaseTitle: "Real Idea Title", reviewStatus: "approved" } as any }
const pending: Submission = { id: "i2", submittedAt: "2026-01-01T00:00:00Z", status: "submitted", formData: { useCaseTitle: "Nope", reviewStatus: "submitted" } as any }

const sess = (role: SessionClaims["role"], email = "me@x.gov"): SessionClaims =>
  ({ userId: "u", email, name: "Me", iat: 0, exp: 9e9, role }) as SessionClaims
const idea = (reviewStatus: string, extra: Record<string, unknown> = {}): Submission => ({
  id: "mine", submittedAt: "2026-01-01T00:00:00Z", ownerEmail: "me@x.gov", businessUnit: "atr",
  formData: { reviewStatus, useCaseTitle: "Mine", ...extra } as any,
})
const write = (existing: Submission | null, reuseCheck: unknown, role: SessionClaims["role"] = "submitter", extra: Record<string, unknown> = {}) =>
  authorizeWrite({
    session: role === "submitter" ? sess(role) : { ...sess(role), businessUnit: "atr" } as SessionClaims,
    existing,
    formData: { ...(existing?.formData as object), ...(reuseCheck === undefined ? {} : { reuseCheck }), ...extra },
    now: NOW, toolsInUse: tools, approvedIdeas: [approved],
    bureauTier: false, reviewerDecides: false,
  })

const good = { choice: "use_that", ids: ["t1", "i1"] }

describe("saving reuseCheck", () => {
  it("stores the server's titles and time, not the browser's", () => {
    const r = write(idea("draft"), { ...good, at: "1999-01-01", matches: [{ id: "t1", title: "FORGED" }] })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.reuseCheck).toEqual({
      choice: "use_that",
      matches: [{ id: "t1", title: "Real Tool Name" }, { id: "i1", title: "Real Idea Title" }],
      at: NOW,
    })
  })
  it("keeps the explanation for 'mine is different'", () => {
    const r = write(idea("draft"), { choice: "mine_different", ids: ["t1"], differenceText: "  ours covers field units  " })
    expect(r.ok && (r.formData.reuseCheck as any).differenceText).toBe("ours covers field units")
  })
  it("refuses a forged choice with 422", () => {
    expect(write(idea("draft"), { choice: "yes", ids: [] })).toMatchObject({ ok: false, status: 422 })
  })
  it("refuses an unknown id, and an idea that is not approved, with 422", () => {
    expect(write(idea("draft"), { choice: "not_sure", ids: ["zzz"] })).toMatchObject({ ok: false, status: 422 })
    const r = authorizeWrite({ session: sess("submitter"), existing: idea("draft"), formData: { reviewStatus: "draft", reuseCheck: { choice: "not_sure", ids: ["i2"] } },
      now: NOW, toolsInUse: tools, approvedIdeas: [pending], bureauTier: false, reviewerDecides: false })
    expect(r).toMatchObject({ ok: false, status: 422 })
  })
  it("refuses 'different' with fewer than three words, with 422", () => {
    expect(write(idea("draft"), { choice: "mine_different", ids: [] })).toMatchObject({ ok: false, status: 422 })
    expect(write(idea("draft"), { choice: "mine_different", ids: [], differenceText: "two words" })).toMatchObject({ ok: false, status: 422 })
  })
  it("lets the owner set it on a draft, on a new draft, and when waiting for information", () => {
    expect(write(idea("draft"), good).ok).toBe(true)
    expect(write(null, good, "submitter", { reviewStatus: "draft" }).ok).toBe(true)
    expect(write(idea("needs_info"), good).ok).toBe(true)
  })
  it("does not let the owner change it after sending", () => {
    for (const status of ["submitted", "in_review"]) {
      expect(write(idea(status), good)).toMatchObject({ ok: false, status: 403 })
    }
    // Decided ideas are locked outright (409) before this rule is reached.
    for (const status of ["approved", "rejected"]) expect(write(idea(status), good).ok).toBe(false)
  })
  it("lets an unchanged stored value pass after sending", () => {
    const stored = { choice: "not_sure", matches: [], at: "2026-10-01T00:00:00Z" }
    expect(write(idea("submitted", { reuseCheck: stored }), stored).ok).toBe(true)
  })
  it("never lets a reviewer or an admin change it, in any status", () => {
    for (const role of ["reviewer", "admin"] as const) {
      for (const status of ["draft", "submitted", "needs_info", "in_review"]) {
        expect(write(idea(status), good, role)).toMatchObject({ ok: false, status: 403 })
      }
    }
  })
})
