// @vitest-environment node
//
// IB-3: getNextStepAdvice. Reviewer or admin only, the idea must be visible and
// cleared, and the investment board must be on. The database and the assistant
// are mocked so the tests can read exactly what is loaded and sent.

import { describe, it, expect, beforeEach, vi } from "vitest"
import { signSession, SESSION_COOKIE_NAME } from "@/lib/session/token"

let jar: string | undefined
vi.mock("next/headers", () => ({
  cookies: () => ({ get: (n: string) => (n === SESSION_COOKIE_NAME && jar ? { value: jar } : undefined) }),
}))

type Row = { id: string; submitted_at: string; form_data: Record<string, unknown>; status: string | null; owner_email: string | null; business_unit: string | null; office: string | null }
let rows: Row[] = []
const lookups: string[] = []
vi.mock("@/lib/supabaseClient", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          limit: async () => {
            lookups.push(id)
            return { data: rows.filter((r) => r.id === id), error: null }
          },
        }),
      }),
    }),
  }),
}))

vi.mock("@/lib/modelProvider", () => ({ getModel: () => "mock-model" }))
const generate = vi.fn()
vi.mock("@/lib/aiResilience", () => ({ generateObjectResilient: (...a: unknown[]) => generate(...a) }))

import { getNextStepAdvice } from "@/app/next-step-actions"

const base = { userId: "u1", email: "me@x-gov.test", name: "Me", jobRole: "", businessUnit: "", office: "" }
const as = (role: "submitter" | "reviewer" | "admin", extra: Partial<typeof base> = {}) => signSession({ ...base, ...extra, role })

const row = (id: string, formData: Record<string, unknown>, extra: Partial<Row> = {}): Row => ({
  id,
  submitted_at: "2026-01-01T00:00:00Z",
  form_data: formData,
  status: null,
  owner_email: "owner@x-gov.test",
  business_unit: "hrfm",
  office: null,
  ...extra,
})

const TEXT = { useCaseTitle: "Memo helper", useCaseDescription: "Help staff draft a memo and a letter faster" }
const REFUSED = { advice: null, source: "none" }

beforeEach(() => {
  process.env.KEYSTONE_SESSION_SECRET = "actions-secret-actions-secret"
  process.env.NEXT_PUBLIC_TENANT = "es2"
  jar = undefined
  lookups.length = 0
  rows = [
    row("ok", { ...TEXT, reviewStatus: "approved" }),
    row("open", { ...TEXT, reviewStatus: "in_review" }),
    row("other", { ...TEXT, reviewStatus: "approved" }, { business_unit: "logfin", office: "office-2" }),
  ]
  generate.mockReset().mockResolvedValue({
    object: { track: "use_what_we_have", why: "Use the Document drafting assistant, which already drafts memos and letters.", pilotFirst: false },
  })
})

describe("getNextStepAdvice", () => {
  it("refuses a submitter before any lookup or AI call", async () => {
    jar = as("submitter", { email: "owner@x-gov.test" })
    await expect(getNextStepAdvice("ok")).rejects.toMatchObject({ name: "SessionError", status: 403 })
    expect(lookups).toEqual([])
    expect(generate).not.toHaveBeenCalled()
  })

  it("is refused when the setting is off, with no lookup or AI call", async () => {
    process.env.NEXT_PUBLIC_TENANT = "uspto"
    jar = as("admin")
    expect(await getNextStepAdvice("ok")).toEqual(REFUSED)
    expect(lookups).toEqual([])
    expect(generate).not.toHaveBeenCalled()
  })

  it("is refused for an idea that is not approved", async () => {
    jar = as("reviewer")
    expect(await getNextStepAdvice("open")).toEqual(REFUSED)
    expect(generate).not.toHaveBeenCalled()
  })

  it("is refused for an idea the reviewer cannot see, and for an unknown id", async () => {
    jar = as("reviewer", { businessUnit: "hrfm", office: "office-1" })
    expect(await getNextStepAdvice("other")).toEqual(REFUSED)
    expect(await getNextStepAdvice("nope")).toEqual(REFUSED)
    expect(await getNextStepAdvice("")).toEqual(REFUSED)
    expect(generate).not.toHaveBeenCalled()
  })

  it("returns the assistant's advice, marked plumb, with the matched inventory item", async () => {
    jar = as("reviewer")
    const r = await getNextStepAdvice("ok")
    expect(r.source).toBe("plumb")
    expect(r.advice).toMatchObject({ track: "use_what_we_have", pilotFirst: false })
    expect(r.advice?.why).toContain("Document drafting assistant")
    expect(r.advice?.evidence.map((e) => e.name)).toContain("Document drafting assistant")
    expect(generate).toHaveBeenCalledTimes(1)
    const call = generate.mock.calls[0]
    expect(call[0]).toBe("getNextStepAdvice")
    expect(JSON.stringify(call[1].prompt) + JSON.stringify(call[1].system)).not.toMatch(/anthropic|claude|openai|gpt|gemini/i)
  })

  it("an admin may ask too", async () => {
    jar = as("admin")
    expect((await getNextStepAdvice("ok")).source).toBe("plumb")
  })

  it("an AI failure returns the rule's advice, marked rule", async () => {
    jar = as("reviewer")
    generate.mockRejectedValue(new Error("down"))
    const r = await getNextStepAdvice("ok")
    expect(r.source).toBe("rule")
    expect(r.advice?.track).toBe("use_what_we_have")
    expect(r.advice?.evidence.length).toBeGreaterThan(0)
  })

  it("a track outside the allowed list falls back to the rule", async () => {
    jar = as("reviewer")
    for (const track of ["to_decide", "not_a_track"]) {
      generate.mockResolvedValue({ object: { track, why: "Use the Document drafting assistant.", pilotFirst: false } })
      const r = await getNextStepAdvice("ok")
      expect(r.source).toBe("rule")
      expect(r.advice?.track).toBe("use_what_we_have")
    }
  })

  it("an empty why falls back to the rule", async () => {
    jar = as("reviewer")
    generate.mockResolvedValue({ object: { track: "buy", why: "  ", pilotFirst: false } })
    expect((await getNextStepAdvice("ok")).source).toBe("rule")
  })

  it("a why that does not name the matched item it relies on falls back to the rule", async () => {
    jar = as("reviewer")
    generate.mockResolvedValue({ object: { track: "use_what_we_have", why: "A tool we have may fit.", pilotFirst: false } })
    expect((await getNextStepAdvice("ok")).source).toBe("rule")
  })

  it("keeps pilotFirst on when the rule says so, even if the assistant says no", async () => {
    jar = as("reviewer")
    rows.push(row("risky", { ...TEXT, reviewStatus: "approved", highImpact: true, highImpactFactors: ["rights"] }))
    const r = await getNextStepAdvice("risky")
    expect(r.advice?.pilotFirst).toBe(true)
    expect(r.advice?.why.endsWith("Pilot it before it goes into use.")).toBe(true)
  })
})
