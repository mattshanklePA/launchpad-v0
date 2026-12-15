// @vitest-environment node
//
// IB-1: POST /api/next-step. Setting off: 404. Otherwise session, scope, role,
// approved-only, and only form_data.nextStep is written.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { signSession, SESSION_COOKIE_NAME } from "@/lib/session/token"

type Row = Record<string, any>
let rows: Row[] = []
let updates: Row[] = []

vi.mock("@/lib/supabaseClient", () => {
  const fake = {
    from(table: string) {
      let filterId: string | null = null
      let payload: Row | null = null
      const b: any = {
        select: () => b,
        limit: () => b,
        eq: (_c: string, v: string) => ((filterId = v), b),
        update: (r: Row) => ((payload = r), b),
        then: (res: (v: unknown) => unknown) => {
          if (payload) {
            updates.push({ table, id: filterId, ...payload })
            rows = rows.map((r) => (r.id === filterId ? { ...r, ...payload } : r))
            return Promise.resolve({ data: null, error: null }).then(res)
          }
          return Promise.resolve({ data: rows.filter((r) => !filterId || r.id === filterId), error: null }).then(res)
        },
      }
      return b
    },
  }
  return { getSupabaseAdmin: () => fake }
})

import * as route from "@/app/api/next-step/route"

const row = (id: string, status: string, over: Row = {}): Row => ({
  id, submitted_at: "2026-01-01T00:00:00.000Z", status, owner_email: "own@x-gov.test", business_unit: "os", office: null,
  form_data: { useCaseTitle: "Idea", reviewStatus: status, submitterEmail: "own@x-gov.test", submitterOffice: "os", comments: [{ id: "c" }] },
  ...over,
})

type Who = { role: string; email: string; businessUnit?: string }
const post = (who: Who, body: unknown) => {
  const token = signSession({ userId: "u", name: "Who", ...who } as any)
  return route.POST(new Request("http://localhost/api/next-step", {
    method: "POST",
    headers: { cookie: `${SESSION_COOKIE_NAME}=${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }))
}
const admin: Who = { role: "admin", email: "exec@x-gov.test" }
const setBuy = { submissionId: "a1", change: { type: "set_track", track: "buy", owner: { name: "Own", email: "own@x-gov.test" } } }

const original = process.env.NEXT_PUBLIC_TENANT
beforeEach(() => {
  process.env.KEYSTONE_SESSION_SECRET = "next-step-test-secret-next-step-test-secret"
  process.env.NEXT_PUBLIC_TENANT = "es2"
  vi.spyOn(console, "error").mockImplementation(() => {})
  rows = [row("a1", "approved"), row("s1", "submitted"), row("o1", "approved", { business_unit: "other" })]
  updates = []
})
afterEach(() => {
  if (original === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = original
})

describe("POST /api/next-step", () => {
  it("answers 404 when the setting is off, and stores nothing", async () => {
    for (const t of ["uspto", "doc", "dow"]) {
      process.env.NEXT_PUBLIC_TENANT = t
      const res = await post(admin, setBuy)
      expect(res.status).toBe(404)
    }
    expect(updates).toHaveLength(0)
  })
  it("needs a session", async () => {
    const res = await route.POST(new Request("http://localhost/api/next-step", { method: "POST", body: JSON.stringify(setBuy) }))
    expect(res.status).toBe(401)
  })
  it("refuses a submitter, even for their own idea", async () => {
    const res = await post({ role: "submitter", email: "own@x-gov.test", businessUnit: "os" }, setBuy)
    expect(res.status).toBe(403)
    expect(updates).toHaveLength(0)
  })
  it("refuses set_track from a reviewer", async () => {
    const res = await post({ role: "reviewer", email: "rev@x-gov.test", businessUnit: "os" }, setBuy)
    expect(res.status).toBe(403)
    expect(updates).toHaveLength(0)
  })
  it("lets a reviewer suggest", async () => {
    const res = await post({ role: "reviewer", email: "rev@x-gov.test", businessUnit: "os" }, { submissionId: "a1", change: { type: "suggest", track: "market_research" } })
    expect(res.status).toBe(200)
    expect((await res.json()).nextStep.suggested.track).toBe("market_research")
  })
  it("admin sets a track: stores form_data.nextStep only and returns it", async () => {
    const res = await post(admin, setBuy)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.nextStep).toMatchObject({ track: "buy", decidedBy: { email: "exec@x-gov.test" } })
    expect(updates).toHaveLength(1)
    expect(Object.keys(updates[0]).sort()).toEqual(["form_data", "id", "table"])
    const before = row("a1", "approved").form_data
    expect(updates[0].form_data).toEqual({ ...before, nextStep: body.nextStep })
  })
  it("allows update for the owner, refuses it for another reviewer", async () => {
    await post(admin, setBuy)
    const upd = { submissionId: "a1", change: { type: "update", stepsDone: ["path"] } }
    const own = await post({ role: "reviewer", email: "OWN@x-gov.test", businessUnit: "os" }, upd)
    expect(own.status).toBe(200)
    expect((await own.json()).nextStep.stepsDone).toEqual(["path"])
    const other = await post({ role: "reviewer", email: "rev@x-gov.test", businessUnit: "os" }, upd)
    expect(other.status).toBe(403)
  })
  it("refuses an idea that is not approved", async () => {
    const res = await post(admin, { ...setBuy, submissionId: "s1" })
    expect(res.status).toBe(409)
    expect(updates).toHaveLength(0)
  })
  it("refuses an idea outside the caller's scope", async () => {
    const res = await post({ role: "reviewer", email: "rev@x-gov.test", businessUnit: "os" }, { submissionId: "o1", change: { type: "suggest", track: "buy" } })
    expect(res.status).toBe(403)
    expect(updates).toHaveLength(0)
  })
  it("404 for an unknown idea; 400 for a bad body; 422 for a bad change", async () => {
    expect((await post(admin, { ...setBuy, submissionId: "zzz" })).status).toBe(404)
    expect((await post(admin, { change: setBuy.change })).status).toBe(400)
    expect((await post(admin, { submissionId: "a1" })).status).toBe(400)
    expect((await post(admin, { submissionId: "a1", change: { type: "set_track", track: "nope" } })).status).toBe(422)
  })
})
