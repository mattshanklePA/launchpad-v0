// FIX-42 (ES2): part 6 step 2 would not save. The browser works out Plumb's
// risk suggestion from the four risk answers just given; the server worked it
// out from the stored record only, which has no risk answers yet, so agreeing
// with Plumb read as disagreeing and was refused for want of a reason.
// The server now reads the suggestion with the risk answers in this same save.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"

const NOW = "2026-12-05T16:00:00.000Z"
const prevTenant = process.env.NEXT_PUBLIC_TENANT
let authorizeWrite: typeof import("@/lib/serverAccess").authorizeWrite
// The shared test setup puts the tenant back before each test, so it is set again here.
beforeEach(() => { process.env.NEXT_PUBLIC_TENANT = "es2" })
beforeAll(async () => { process.env.NEXT_PUBLIC_TENANT = "es2"; authorizeWrite = (await import("@/lib/serverAccess")).authorizeWrite })
afterAll(() => { if (prevTenant === undefined) delete process.env.NEXT_PUBLIC_TENANT; else process.env.NEXT_PUBLIC_TENANT = prevTenant })

const existing = {
  id: "d1",
  submittedAt: NOW,
  ownerEmail: "dana@x-gov.test",
  businessUnit: "atr",
  office: "acws",
  formData: {
    reviewStatus: "in_review",
    submitterEmail: "dana@x-gov.test",
    submitterOffice: "atr",
    submitterSubOffice: "acws",
    comments: [],
    highImpact: "not_high_impact",
  },
} as unknown as Submission
const alan = { role: "reviewer", email: "alan@x-gov.test", name: "Alan Brooks", businessUnit: "atr", sub: "u", iat: 0, exp: 9e9 } as unknown as SessionClaims
const RISK = { involvesSensitiveData: "no", aiDecisionalImpact: "no", aiHumanReview: "yes", aiModelSourcing: "american_built" }
const write = (patch: Record<string, unknown>) =>
  authorizeWrite({ session: alan, existing, formData: { ...(existing.formData as object), ...patch }, now: NOW, bureauTier: true, departmentFinalApproval: false, reviewerDecides: true })

describe("FIX-42 risk step: the suggestion includes the risk answers in the same save", () => {
  it("agreeing with Plumb's 'On track' (worked out from the four answers being saved) needs no reason", () => {
    const r = write({ ...RISK, rmfProfileReview: { decision: "overridden", proposedOverall: "unknown", overriddenOverall: "on_track" } })
    expect(r).toMatchObject({ ok: true })
    if (r.ok) expect(r.formData.rmfProfileReview).toMatchObject({ decision: "confirmed", proposedOverall: "on_track", byName: "Alan Brooks" })
  })
  it("disagreeing with that suggestion still needs a reason", () => {
    const r = write({ ...RISK, rmfProfileReview: { decision: "overridden", proposedOverall: "unknown", overriddenOverall: "at_risk" } })
    expect(r).toMatchObject({ ok: false, status: 422 })
  })
})
