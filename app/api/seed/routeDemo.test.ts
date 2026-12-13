// @vitest-environment node
//
// U3-1 (#493): the seed picker returns the demo set for the site id `demo`, and
// exactly what it returned before for uspto, doc, es2 and dow. These runs read
// the real seed files (nothing is faked but the database).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

let inserted: { id: string }[] = []

vi.mock("@/lib/supabaseClient", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => Promise.resolve({ count: 0, error: null }),
      insert: (rows: { id: string }[]) => {
        inserted = rows
        return Promise.resolve({ error: null })
      },
    }),
  }),
}))
vi.mock("@/lib/demoResetStamp", () => ({ stampDemoReset: vi.fn().mockResolvedValue(null) }))
vi.mock("@/lib/session/guard", () => ({
  requireSession: () => ({ ok: true, session: { role: "admin", email: "a@b.c" } }),
}))

const prevTenant = process.env.NEXT_PUBLIC_TENANT
beforeEach(() => {
  vi.resetModules()
  inserted = []
})
afterEach(() => {
  if (prevTenant === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prevTenant
})

async function resetAs(tenant: string) {
  process.env.NEXT_PUBLIC_TENANT = tenant
  const { POST } = await import("@/app/api/seed/route")
  const res = await POST(new Request("http://x/api/seed", { method: "POST" }))
  return res.json()
}

describe("the seed picker", () => {
  it("returns the demo set for demo", async () => {
    const { demoSeedSubmissions } = await import("@/lib/seedSubmissionsDemo")
    const body = await resetAs("demo")
    expect(body).toMatchObject({ ok: true, seeded: true, insertedCount: 40 })
    expect(inserted.map((r) => r.id)).toEqual(demoSeedSubmissions.map((s) => s.id))
  })

  it("returns exactly today's uspto set", async () => {
    const { seedSubmissions } = await import("@/lib/seedSubmissions")
    await resetAs("uspto")
    expect(inserted.map((r) => r.id)).toEqual(seedSubmissions.map((s) => s.id))
  })

  it("returns exactly today's doc set", async () => {
    const { docSeedSubmissions } = await import("@/lib/seedSubmissionsDoc")
    await resetAs("doc")
    expect(inserted.map((r) => r.id)).toEqual(docSeedSubmissions.map((s) => s.id))
  })

  it("returns exactly today's es2 set", async () => {
    const { es2SeedSubmissions } = await import("@/lib/seedSubmissionsEs2")
    await resetAs("es2")
    expect(inserted.map((r) => r.id)).toEqual(es2SeedSubmissions.map((s) => s.id))
  })

  it("returns no set for dow", async () => {
    const body = await resetAs("dow")
    expect(body).toMatchObject({ ok: true, seeded: false })
    expect(inserted).toEqual([])
  })
})
