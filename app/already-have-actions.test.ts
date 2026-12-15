// @vitest-environment node
//
// F9-2a (#371): checkAlreadyHave. Approved ideas only; a new four-value object
// plus a plain yes/no scope flag; the flag is worked out on the server.

import { describe, it, expect, beforeEach, vi } from "vitest"
import { signSession, SESSION_COOKIE_NAME } from "@/lib/session/token"

let jar: string | undefined
vi.mock("next/headers", () => ({
  cookies: () => ({ get: (n: string) => (n === SESSION_COOKIE_NAME && jar ? { value: jar } : undefined) }),
}))

let featureOn = true
vi.mock("@/lib/tenant", async () => {
  const { es2 } = await import("@/lib/tenant/es2")
  return { getTenant: () => ({ ...es2, features: { ...es2.features, alreadyHave: featureOn } }) }
})

type Row = { id: string; submitted_at: string; form_data: Record<string, unknown>; status: string | null; owner_email: string | null; business_unit: string | null; office: string | null }
let rows: Row[] = []
vi.mock("@/lib/supabaseClient", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        order: () => ({ range: async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }) }),
      }),
    }),
  }),
}))

import { checkAlreadyHave } from "@/app/already-have-actions"

const TEXT = "review the contract file closeout checklist and flag every missing signature before the audit begins"
const base = { userId: "u1", email: "me@x-gov.test", name: "Me", jobRole: "", businessUnit: "atr", office: "" }
const as = (role: "submitter" | "reviewer" | "admin", extra: Partial<typeof base> = {}) => signSession({ ...base, ...extra, role })

function idea(id: string, status: string, unit: string, extra: Record<string, unknown> = {}): Row {
  return {
    id, submitted_at: "2026-01-01T00:00:00.000Z", status, owner_email: "other@x-gov.test", business_unit: unit, office: null,
    form_data: {
      useCaseTitle: `Title ${id}`, useCaseDescription: TEXT, reviewStatus: status, secretNote: "PRIVATE", submitterEmail: "other@x-gov.test",
      ...extra,
    },
  }
}
const signed = { bureauSignoff: { signedOffAt: "2026-08-02T15:00:00Z" } }

beforeEach(() => {
  process.env.KEYSTONE_SESSION_SECRET = "actions-secret-actions-secret"
  jar = as("submitter", { businessUnit: "atr" })
  rows = []
  featureOn = true
})

describe("checkAlreadyHave", () => {
  it("gives office A exactly the four values plus a no-scope flag for office B's approved idea", async () => {
    rows = [idea("b1", "approved", "hrfm", signed)]
    const r = await checkAlreadyHave(TEXT)
    const hit = r.find((m) => m.id === "b1")!
    expect(Object.keys(hit).sort()).toEqual(["id", "inMyScope", "officeLabel", "statusLine", "title"])
    expect(hit).toMatchObject({ id: "b1", title: "Title b1", inMyScope: false })
    expect(hit.statusLine).toBe("Approved 2 Aug 2026")
    expect(JSON.stringify(r)).not.toContain("PRIVATE")
    expect(JSON.stringify(r)).not.toContain("other@x-gov.test")
  })

  for (const status of ["draft", "submitted", "in_review", "needs_info", "rejected"]) {
    it(`returns nothing for an idea that is ${status}`, async () => {
      rows = [idea("b1", status, "hrfm")]
      expect((await checkAlreadyHave(TEXT)).filter((m) => m.id === "b1")).toEqual([])
    })
  }

  it("says the flag is true for an approved idea the caller can open", async () => {
    rows = [{ ...idea("mine1", "approved", "atr", signed), owner_email: "me@x-gov.test" }]
    const r = await checkAlreadyHave(TEXT)
    expect(r.find((m) => m.id === "mine1")?.inMyScope).toBe(true)
  })

  it("says Approved with no date when there is no sign-off time", async () => {
    rows = [idea("b1", "approved", "hrfm")]
    expect((await checkAlreadyHave(TEXT))[0].statusLine).toBe("Approved")
  })

  it("works the flag out from the session, not from anything the browser sends", async () => {
    rows = [idea("b1", "approved", "hrfm")]
    jar = as("reviewer", { businessUnit: "hrfm" })
    expect((await checkAlreadyHave(TEXT))[0].inMyScope).toBe(true)
    jar = as("reviewer", { businessUnit: "atr" })
    expect((await checkAlreadyHave(TEXT))[0].inMyScope).toBe(false)
    expect(checkAlreadyHave.length).toBe(1) // only the text goes in
  })

  it("carries a plain boolean flag", async () => {
    rows = [idea("b1", "approved", "hrfm")]
    expect(typeof (await checkAlreadyHave(TEXT))[0].inMyScope).toBe("boolean")
  })

  it("refuses a signed-out call", async () => {
    jar = undefined
    await expect(checkAlreadyHave(TEXT)).rejects.toMatchObject({ status: 401 })
  })

  it("refuses a draft over 5,000 characters", async () => {
    await expect(checkAlreadyHave("a".repeat(5001))).rejects.toThrow(/Refused/)
    await expect(checkAlreadyHave("word ".repeat(1000).slice(0, 5000))).resolves.toEqual([])
  })

  it("returns an empty list when the setting is off or missing", async () => {
    rows = [idea("b1", "approved", "hrfm")]
    featureOn = false
    expect(await checkAlreadyHave(TEXT)).toEqual([])
  })
})
