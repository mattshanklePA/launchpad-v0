// FIX-10 item 1: the setting is read from each site's real setup file.
// Off for USPTO, Commerce (doc) and DoW; on for ES2. The default (no argument)
// is the active site, chosen here through NEXT_PUBLIC_TENANT.

import { describe, it, expect, afterEach } from "vitest"
import { authorizeWrite } from "@/lib/serverAccess"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"

const approved: Submission = { id: "i1", submittedAt: "2026-01-01T00:00:00Z", status: "approved", formData: { useCaseTitle: "Another Office Idea", reviewStatus: "approved" } as any }
const mine: Submission = { id: "mine", submittedAt: "2026-01-01T00:00:00Z", ownerEmail: "me@x.gov", businessUnit: "atr", formData: { reviewStatus: "draft", useCaseTitle: "Mine" } as any }
const session = { userId: "u", email: "me@x.gov", name: "Me", iat: 0, exp: 9e9, role: "submitter" } as SessionClaims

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
  it("es2: on, so the answer is stored with the server's title", () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const r = save()
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.formData.reuseCheck as any).matches).toEqual([{ id: "i1", title: "Another Office Idea" }])
  })
})
