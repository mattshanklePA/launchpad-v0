// @vitest-environment node
//
// FIX-10: the POST route. Setting off: approved ideas are never loaded for a
// `reuseCheck`. The response carries the stored formData to the writer.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { signSession, SESSION_COOKIE_NAME } from "@/lib/session/token"

type Row = Record<string, any>
let rows: Row[] = []
let selectAllCalls = 0

vi.mock("@/lib/supabaseClient", () => {
  const fake = {
    from(table: string) {
      let filterId: string | null = null
      let op: "select" | "other" = "select"
      let payload: Row | null = null
      let ranged = false
      const b: any = {
        select: () => b,
        order: () => b,
        limit: () => b,
        range: () => ((ranged = true), b),
        eq: (_c: string, v: string) => ((filterId = v), b),
        upsert: (r: Row) => ((op = "other"), (payload = r), b),
        update: () => ((op = "other"), b),
        then: (res: (v: unknown) => unknown) => {
          if (op === "other") {
            if (payload) rows = [...rows.filter((r) => r.id !== payload!.id), payload]
            return Promise.resolve({ data: null, error: null }).then(res)
          }
          if (table !== "submissions") return Promise.resolve({ data: [], error: null }).then(res)
          if (!filterId && ranged) selectAllCalls++
          const data = filterId ? rows.filter((r) => r.id === filterId) : rows
          return Promise.resolve({ data, error: null }).then(res)
        },
      }
      return b
    },
  }
  return { getSupabaseAdmin: () => fake }
})

import * as submissions from "@/app/api/submissions/route"

const approvedRow: Row = {
  id: "ap", submitted_at: "2026-01-01T00:00:00.000Z", status: "approved", owner_email: "x@x-gov.test", business_unit: "os", office: null,
  form_data: { useCaseTitle: "Another Office Idea", reviewStatus: "approved", submitterEmail: "x@x-gov.test", submitterOffice: "os" },
}

const post = (body: unknown) => {
  const token = signSession({ userId: "u", name: "Me", email: "me@x-gov.test", role: "submitter", businessUnit: "os" } as any)
  return submissions.POST(new Request("http://localhost/api/submissions", {
    method: "POST",
    headers: { cookie: `${SESSION_COOKIE_NAME}=${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  }))
}
const draft = { id: "d1", submittedAt: "2026-02-01T00:00:00.000Z", formData: {
  reviewStatus: "draft", useCaseTitle: "Mine", submitterEmail: "me@x-gov.test", submitterOffice: "os",
  reuseCheck: { choice: "use_that", ids: ["ap"] },
} }

const original = process.env.NEXT_PUBLIC_TENANT
beforeEach(() => {
  process.env.KEYSTONE_SESSION_SECRET = "reuse-test-secret-reuse-test-secret"
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
  rows = [approvedRow]
  selectAllCalls = 0
})
afterEach(() => {
  if (original === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = original
})

describe("POST /api/submissions with reuseCheck", () => {
  it("setting off: does not load the approved ideas, and saves without reuseCheck", async () => {
    process.env.NEXT_PUBLIC_TENANT = "uspto"
    const res = await post(draft)
    expect(res.status).toBe(200)
    expect(selectAllCalls).toBe(0)
    const saved = rows.find((r) => r.id === "d1")!
    expect(saved.form_data).not.toHaveProperty("reuseCheck")
    expect(JSON.stringify(saved)).not.toContain("Another Office Idea")
  })
  it("setting on: loads the approved ideas and stores the server's titles", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const res = await post(draft)
    expect(res.status).toBe(200)
    expect(selectAllCalls).toBeGreaterThan(0)
    expect(rows.find((r) => r.id === "d1")!.form_data.reuseCheck.matches).toEqual([{ id: "ap", title: "Another Office Idea" }])
  })
  it("returns the stored formData to the writer, and sends the same id twice as one record", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const first = await (await post({ ...draft, formData: { ...draft.formData, reviewStatus: "submitted" } })).json()
    expect(first.formData.reuseCheck).toMatchObject({ choice: "use_that", matches: [{ id: "ap", title: "Another Office Idea" }] })
    expect(first.formData.reuseCheck.at).toEqual(expect.any(String))
    const again = await post({ ...draft, formData: { ...draft.formData, reviewStatus: "submitted" } })
    expect(again.status).toBe(200)
    expect(rows.filter((r) => r.id === "d1")).toHaveLength(1)
  })
})
