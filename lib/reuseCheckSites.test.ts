// FIX-10 item 1: the setting is read from each site's real setup file.
// Off for USPTO, Commerce (doc) and DoW; on for ES2 and, since U3-3, the demo site. The default (no argument)
// is the active site, chosen here through NEXT_PUBLIC_TENANT.

import { describe, it, expect, afterEach } from "vitest"
import { authorizeWrite } from "@/lib/serverAccess"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"

const approved: Submission = { id: "i1", submittedAt: "2026-01-01T00:00:00Z", status: "approved", formData: { useCaseTitle: "Another Office Idea", reviewStatus: "approved" } as any }
const mine: Submission = { id: "mine", submittedAt: "2026-01-01T00:00:00Z", ownerEmail: "me@x-gov.test", businessUnit: "atr", formData: { reviewStatus: "draft", useCaseTitle: "Mine" } as any }
const session = { userId: "u", email: "me@x-gov.test", name: "Me", iat: 0, exp: 9e9, role: "submitter" } as SessionClaims

const save = () =>
  authorizeWrite({
    session, existing: mine, now: "2026-11-10T12:00:00.000Z", bureauTier: false, reviewerDecides: false,
    toolsInUse: [], approvedIdeas: [approved],
    formData: { reviewStatus: "draft", useCaseTitle: "Mine", reuseCheck: { choice: "use_that", ids: ["i1"] } },
  })

const original = process.env.NEXT_PUBLIC_TENANT
afterEach(() => {
  if (original === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = original
})

describe("FIX-10: reuseCheck on each site's own setting", () => {
  for (const site of ["uspto", "doc", "dow"]) {
    it(`${site}: off, so the answer is dropped and no other idea's title is stored`, () => {
      process.env.NEXT_PUBLIC_TENANT = site
      const r = save()
      expect(r.ok).toBe(true)
      if (r.ok) {
        expect(r.formData).not.toHaveProperty("reuseCheck")
        expect(JSON.stringify(r.formData)).not.toContain("Another Office Idea")
      }
    })
  }
  // U3-3: the demo site moves from off to on. Same rule as ES2: only the title is stored.
  for (const site of ["es2", "demo"]) {
    it(`${site}: on, so the answer is stored with the server's title`, () => {
      process.env.NEXT_PUBLIC_TENANT = site
      const r = save()
      expect(r.ok).toBe(true)
      if (r.ok) expect((r.formData.reuseCheck as any).matches).toEqual([{ id: "i1", title: "Another Office Idea" }])
    })
  }
})

describe("FIX-11: an open idea the route passed in may be named", () => {
  const open: Submission = { id: "o1", submittedAt: "2026-01-01T00:00:00Z", ownerEmail: "me@x-gov.test", businessUnit: "atr", formData: { useCaseTitle: "My Earlier Idea", reviewStatus: "in_review" } as any }
  const draftIdea: Submission = { id: "d1", submittedAt: "2026-01-01T00:00:00Z", ownerEmail: "me@x-gov.test", businessUnit: "atr", formData: { useCaseTitle: "A Draft", reviewStatus: "draft" } as any }
  const run = (ids: string[], list: Submission[]) =>
    authorizeWrite({
      session, existing: mine, now: "2026-11-10T12:00:00.000Z", bureauTier: false, reviewerDecides: false, alreadyHave: true,
      toolsInUse: [], approvedIdeas: list,
      formData: { reviewStatus: "draft", useCaseTitle: "Mine", reuseCheck: { choice: "not_sure", ids } },
    })
  it("accepts an in-review idea in the list and stores the server's title", () => {
    const r = run(["o1"], [open])
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.formData.reuseCheck as any).matches).toEqual([{ id: "o1", title: "My Earlier Idea" }])
  })
  it("still refuses a draft, even when it is in the list", () => {
    expect(run(["d1"], [draftIdea]).ok).toBe(false)
  })
  it("still refuses an id that is not in the list", () => {
    expect(run(["o1"], []).ok).toBe(false)
  })
})
