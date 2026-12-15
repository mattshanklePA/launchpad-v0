import { describe, it, expect } from "vitest"
import { authorizeWrite, viewerFromSession, visibleToSession } from "@/lib/serverAccess"
import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"

const NOW = "2026-11-10T12:00:00.000Z"

function sub(id: string, p: Partial<Submission> & { fd?: Record<string, unknown> }): Submission {
  return {
    id,
    submittedAt: "2026-01-01T00:00:00.000Z",
    formData: (p.fd ?? {}) as any,
    status: p.status,
    ownerEmail: p.ownerEmail,
    businessUnit: p.businessUnit,
    office: p.office,
  }
}

function sess(p: Partial<SessionClaims> & { role: SessionClaims["role"] }): SessionClaims {
  return { userId: "u", email: "me@x-gov.test", name: "Me", iat: 0, exp: 9e9, ...p }
}

const all = [
  sub("a", { ownerEmail: "alice@x-gov.test", businessUnit: "noaa", office: "nws" }),
  sub("b", { ownerEmail: "bob@x-gov.test", businessUnit: "noaa", office: "nos" }),
  sub("c", { ownerEmail: "cat@x-gov.test", businessUnit: "census" }),
]
const ids = (r: Submission[]) => r.map((s) => s.id).sort()

describe("visibleToSession (reuses visibleSubmissions with the verified session)", () => {
  it("submitter: only own records", () => {
    expect(ids(visibleToSession(all, sess({ role: "submitter", email: "Alice@x-gov.test" })))).toEqual(["a"])
  })
  it("office-scoped reviewer: only their office", () => {
    expect(ids(visibleToSession(all, sess({ role: "reviewer", businessUnit: "noaa", office: "nws" })))).toEqual(["a"])
  })
  it("bureau-scoped reviewer: their bureau", () => {
    expect(ids(visibleToSession(all, sess({ role: "reviewer", businessUnit: "noaa" })))).toEqual(["a", "b"])
  })
  it("department admin (no unit) and os admin: everything", () => {
    expect(visibleToSession(all, sess({ role: "admin" }))).toHaveLength(3)
    expect(visibleToSession(all, sess({ role: "admin", businessUnit: "os" }))).toHaveLength(3)
  })
  it("null unit/office claims map to undefined", () => {
    expect(viewerFromSession(sess({ role: "reviewer", businessUnit: null, office: null }))).toMatchObject({
      businessUnit: undefined,
      office: undefined,
    })
  })
})

describe("authorizeWrite", () => {
  const owned = sub("a", {
    ownerEmail: "me@x-gov.test",
    businessUnit: "noaa",
    fd: { submitterEmail: "me@x-gov.test", reviewStatus: "needs_info", comments: [{ id: "c1", body: "q", authorRole: "reviewer", authorName: "R", createdAt: "t" }] },
  })

  it("submitter can create their own record, owner forced to the session email", () => {
    const r = authorizeWrite({ session: sess({ role: "submitter" }), existing: null, formData: { submitterEmail: "other@x-gov.test" }, now: NOW })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.submitterEmail).toBe("me@x-gov.test")
  })
  it("submitter cannot create a pre-approved record or carry a sign-off", () => {
    const s = sess({ role: "submitter" })
    expect(authorizeWrite({ session: s, existing: null, formData: { reviewStatus: "approved" }, now: NOW })).toMatchObject({ ok: false, status: 403 })
    expect(authorizeWrite({ session: s, existing: null, formData: { bureauSignoff: { decision: "approved" } }, now: NOW })).toMatchObject({ ok: false, status: 403 })
  })
  it("submitter cannot touch another person's record", () => {
    const other = sub("z", { ownerEmail: "bob@x-gov.test", fd: { submitterEmail: "bob@x-gov.test" } })
    expect(authorizeWrite({ session: sess({ role: "submitter" }), existing: other, formData: { submitterEmail: "bob@x-gov.test", x: 1 }, now: NOW })).toMatchObject({ ok: false, status: 403 })
  })
  it("submitter cannot change status on their own record", () => {
    const r = authorizeWrite({ session: sess({ role: "submitter" }), existing: owned, formData: { ...(owned.formData as any), reviewStatus: "approved" }, now: NOW })
    expect(r).toMatchObject({ ok: false, status: 403 })
  })
  it("submitter can reply (needs_info -> submitted); comment is stamped server-side as a submitter", () => {
    const fd = {
      ...(owned.formData as any),
      reviewStatus: "submitted",
      comments: [...(owned.formData as any).comments, { id: "c2", body: "a", authorRole: "admin", authorName: "Forged", createdAt: "1999" }],
    }
    const r = authorizeWrite({ session: sess({ role: "submitter" }), existing: owned, formData: fd, now: NOW })
    expect(r.ok).toBe(true)
    if (r.ok) {
      const c = (r.formData.comments as any[])[1]
      expect(c).toMatchObject({ authorRole: "submitter", authorName: "Me", createdAt: NOW })
    }
  })
  it("submitter cannot rewrite existing comments", () => {
    const fd = { ...(owned.formData as any), comments: [{ id: "c1", body: "edited" }] }
    expect(authorizeWrite({ session: sess({ role: "submitter" }), existing: owned, formData: fd, now: NOW })).toMatchObject({ ok: false, status: 403 })
  })

  it("reviewer in scope stamps signedOffAt from the server, ignoring the browser value", () => {
    const rec = sub("a", { businessUnit: "noaa", office: "nws", fd: { reviewStatus: "in_review" } })
    const fd = {
      reviewStatus: "approved",
      bureauSignoff: { bureau: "noaa", decision: "approved", signedOffByName: "Spoof", signedOffByEmail: "spoof@x", signedOffAt: "1999-01-01T00:00:00.000Z" },
    }
    const r = authorizeWrite({ session: sess({ role: "reviewer", businessUnit: "noaa", office: "nws" }), existing: rec, formData: fd, now: NOW })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.bureauSignoff).toMatchObject({ signedOffAt: NOW, signedOffByEmail: "me@x-gov.test", signedOffByName: "Me" })
  })
  it("an unchanged existing sign-off keeps its original timestamp", () => {
    const so = { bureau: "noaa", decision: "approved", signedOffByName: "R", signedOffByEmail: "r@x", signedOffAt: "2026-01-02T00:00:00.000Z" }
    const rec = sub("a", { businessUnit: "noaa", fd: { reviewStatus: "approved", bureauSignoff: so } })
    const r = authorizeWrite({ session: sess({ role: "admin" }), existing: rec, formData: { reviewStatus: "approved", bureauSignoff: so }, now: NOW })
    expect(r.ok && (r.formData.bureauSignoff as any).signedOffAt).toBe(so.signedOffAt)
  })
  it("department approval and rationalization decisions are stamped by the server", () => {
    const rec = sub("a", { businessUnit: "noaa", fd: {} })
    const r = authorizeWrite({
      session: sess({ role: "admin" }),
      existing: rec,
      formData: { departmentApproval: { decision: "approved", byName: "x", byEmail: "x", at: "1999" }, rationalization: { decision: "consolidated", decidedBy: "x", decidedAt: "1999" } },
      now: NOW,
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.formData.departmentApproval).toMatchObject({ at: NOW, byEmail: "me@x-gov.test" })
      expect(r.formData.rationalization).toMatchObject({ decidedAt: NOW, decidedBy: "Me" })
    }
  })
  it("bureau-scoped reviewer cannot write outside their bureau/office", () => {
    const s = sess({ role: "reviewer", businessUnit: "noaa", office: "nws" })
    const nos = sub("b", { businessUnit: "noaa", office: "nos" })
    const census = sub("c", { businessUnit: "census" })
    expect(authorizeWrite({ session: s, existing: nos, formData: { reviewStatus: "approved" }, now: NOW })).toMatchObject({ ok: false, status: 403 })
    expect(authorizeWrite({ session: s, existing: census, formData: { reviewStatus: "approved" }, now: NOW })).toMatchObject({ ok: false, status: 403 })
  })
  it("department admin and os admin can write anywhere", () => {
    const census = sub("c", { businessUnit: "census" })
    expect(authorizeWrite({ session: sess({ role: "admin" }), existing: census, formData: { reviewStatus: "approved" }, now: NOW }).ok).toBe(true)
    expect(authorizeWrite({ session: sess({ role: "admin", businessUnit: "os" }), existing: census, formData: { reviewStatus: "approved" }, now: NOW }).ok).toBe(true)
  })
})

describe("authorizeWrite: decided records are locked", () => {
  const signoff = { bureau: "noaa", decision: "approved", signedOffByName: "R", signedOffByEmail: "r@x-gov.test", signedOffAt: "t" }
  const rec = (status: string, extra: Record<string, unknown> = {}) =>
    sub("d", {
      ownerEmail: "alice@x-gov.test",
      businessUnit: "noaa",
      fd: { reviewStatus: status, submitterEmail: "alice@x-gov.test", highImpact: "not_high_impact", comments: [], ...extra },
    })
  const reviewer = sess({ role: "reviewer", email: "r@x-gov.test", name: "R", businessUnit: "noaa" })
  const admin = sess({ role: "admin", email: "a@x-gov.test", name: "A" })
  const edit = (existing: Submission, patch: Record<string, unknown>, session = reviewer) =>
    authorizeWrite({ session, existing, formData: { ...(existing.formData as object), ...patch }, now: NOW, bureauTier: true, reviewerDecides: false })

  for (const status of ["approved", "rejected"]) {
    const locked = rec(status, { bureauSignoff: signoff })
    it(`refuses a governance edit on a ${status} record with a clear error`, () => {
      const r = edit(locked, { highImpact: "high_impact" })
      expect(r).toMatchObject({ ok: false, status: 409 })
      expect((r as { error: string }).error).toMatch(/decided|locked|signed off/i)
    })
    it(`refuses an RMF confirm on a ${status} record`, () => {
      expect(edit(locked, { rmfProfileReview: { decision: "confirmed" } }).ok).toBe(false)
    })
    it(`refuses moving a ${status} record back to needs_info (Send & request info)`, () => {
      expect(edit(locked, { reviewStatus: "needs_info" }).ok).toBe(false)
    })
    it(`admin may reopen a ${status} record on purpose (status change away from decided)`, () => {
      expect(edit(locked, { reviewStatus: "in_review" }, admin).ok).toBe(true)
    })
    it(`admin may not edit governance while a ${status} record stays decided`, () => {
      expect(edit(locked, { highImpact: "high_impact" }, admin).ok).toBe(false)
    })
    it(`still lets a comment be added to a ${status} record`, () => {
      const c = { id: "c1", body: "hi", authorRole: "reviewer", authorName: "x", createdAt: "t" }
      expect(edit(locked, { comments: [c] }).ok).toBe(true)
    })
  }

  it("allows the same governance edit on an in-review record", () => {
    expect(edit(rec("in_review"), { highImpact: "high_impact" }).ok).toBe(true)
  })
  it("with reviewerDecides on (ES2), the same in-review high-impact write without a reason is refused (F7-1 rule pinned)", () => {
    const existing = rec("in_review")
    const r = authorizeWrite({
      session: reviewer,
      existing,
      formData: { ...(existing.formData as object), highImpact: "high_impact" },
      now: NOW,
      bureauTier: true,
      reviewerDecides: true,
    })
    // Pinned: the refusal is a 422 with the plain message, not just "not ok".
    expect(r).toMatchObject({ ok: false, status: 422, error: "Add a one-line reason when your answer differs from Plumb's." })
  })
  it("allows the approving write itself (in review -> approved)", () => {
    expect(edit(rec("in_review"), { reviewStatus: "approved", bureauSignoff: signoff }).ok).toBe(true)
  })
  it("a decision not yet signed off on a bureau-tier tenant is still reversible", () => {
    expect(edit(rec("approved"), { reviewStatus: "in_review" }).ok).toBe(true)
  })
})

describe("authorizeWrite: decisions allowed after sign-off (FIX-1)", () => {
  const signoff = { bureau: "noaa", decision: "approved", signedOffByName: "R", signedOffByEmail: "r@x-gov.test", signedOffAt: "t" }
  const rec = (extra: Record<string, unknown> = {}) =>
    sub("d", {
      ownerEmail: "alice@x-gov.test",
      businessUnit: "noaa",
      fd: { reviewStatus: "approved", submitterEmail: "alice@x-gov.test", comments: [], bureauSignoff: signoff, ...extra },
    })
  const reviewer = sess({ role: "reviewer", email: "r@x-gov.test", name: "R", businessUnit: "noaa" })
  const otherReviewer = sess({ role: "reviewer", email: "o@x-gov.test", name: "O", businessUnit: "census" })
  const deptAdmin = sess({ role: "admin", email: "dept@x-gov.test", name: "Dept Admin" })
  const osAdmin = sess({ role: "admin", email: "os@x-gov.test", name: "OS Admin", businessUnit: "os" })
  const bureauAdmin = sess({ role: "admin", email: "ba@x-gov.test", name: "Bureau Admin", businessUnit: "noaa" })
  const submitter = sess({ role: "submitter", email: "alice@x-gov.test", name: "Alice" })
  const DA = { decision: "approved", byName: "browser", byEmail: "browser@x-gov.test", at: "browser-time" }
  const RA = { decision: "consolidate", decidedBy: "browser", decidedAt: "browser-time" }
  const write = (
    existing: Submission,
    patch: Record<string, unknown>,
    session: SessionClaims,
    opts: { bureauTier?: boolean; departmentFinalApproval?: boolean } = {},
  ) =>
    authorizeWrite({
      session,
      existing,
      formData: { ...(existing.formData as object), ...patch },
      now: NOW,
      bureauTier: opts.bureauTier ?? true,
      departmentFinalApproval: opts.departmentFinalApproval ?? true,
      // These cases test the lock and the reopen, not the F7-1 reason rule; pinned explicitly so they read the same under every tenant.
      reviewerDecides: false,
    })

  it("lets the department-level admin set departmentApproval, stamped by the server", () => {
    const r = write(rec(), { departmentApproval: DA }, deptAdmin)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.departmentApproval).toMatchObject({ byName: "Dept Admin", byEmail: "dept@x-gov.test", at: NOW })
  })
  it("lets an OS admin set departmentApproval", () => {
    expect(write(rec(), { departmentApproval: DA }, osAdmin).ok).toBe(true)
  })
  it("refuses departmentApproval when the tenant has department approval off (ES2)", () => {
    expect(write(rec(), { departmentApproval: DA }, deptAdmin, { departmentFinalApproval: false })).toMatchObject({ ok: false, status: 409 })
  })
  it("refuses departmentApproval from a person who may not give it", () => {
    expect(write(rec(), { departmentApproval: DA }, reviewer).ok).toBe(false)
  })
  it("refuses departmentApproval from an admin who belongs to one bureau", () => {
    expect(write(rec(), { departmentApproval: DA }, bureauAdmin).ok).toBe(false)
  })
  it("lets a reviewer in scope set rationalization, stamped by the server", () => {
    const r = write(rec(), { rationalization: RA }, reviewer)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.rationalization).toMatchObject({ decidedBy: "R", decidedAt: NOW })
  })
  it("refuses rationalization from a reviewer outside the office with 403", () => {
    expect(write(rec(), { rationalization: RA }, otherReviewer)).toMatchObject({ ok: false, status: 403 })
  })
  it("refuses rationalization plus any other changed key with 409", () => {
    expect(write(rec(), { rationalization: RA, highImpact: "high_impact" }, reviewer)).toMatchObject({ ok: false, status: 409 })
  })
  it("refuses departmentApproval plus any other changed key with 409", () => {
    expect(write(rec(), { departmentApproval: DA, highImpact: "high_impact" }, deptAdmin)).toMatchObject({ ok: false, status: 409 })
  })
  it("refuses a submitter changing either key", () => {
    expect(write(rec(), { rationalization: RA }, submitter).ok).toBe(false)
    expect(write(rec(), { departmentApproval: DA }, submitter).ok).toBe(false)
  })
  it("an admin reopening still works with other changes carried along", () => {
    expect(write(rec(), { reviewStatus: "in_review", highImpact: "high_impact" }, deptAdmin).ok).toBe(true)
  })
  it("no bureau tier (USPTO, DoW): a reviewer in scope may set rationalization on an approved record", () => {
    const existing = sub("u", { ownerEmail: "alice@x-gov.test", fd: { reviewStatus: "approved", submitterEmail: "alice@x-gov.test", comments: [] } })
    expect(write(existing, { rationalization: RA }, sess({ role: "reviewer", email: "r@x-gov.test", name: "R" }), { bureauTier: false, departmentFinalApproval: false }).ok).toBe(true)
  })

  describe("flows under the real tenant setting", () => {
    const withTenant = (id: string, fn: () => void) => {
      const prev = process.env.NEXT_PUBLIC_TENANT
      process.env.NEXT_PUBLIC_TENANT = id
      try {
        fn()
      } finally {
        if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
        else process.env.NEXT_PUBLIC_TENANT = prev
      }
    }
    const raw = (existing: Submission, patch: Record<string, unknown>, session: SessionClaims) =>
      authorizeWrite({ session, existing, formData: { ...(existing.formData as object), ...patch }, now: NOW })

    it("Commerce (doc): approve, bureau sign-off, then department approval is stored", () => {
      withTenant("doc", () => {
        const open = sub("f", { ownerEmail: "alice@x-gov.test", businessUnit: "noaa", fd: { reviewStatus: "in_review", submitterEmail: "alice@x-gov.test", comments: [] } })
        const step1 = raw(open, { reviewStatus: "approved", bureauSignoff: { bureau: "noaa", decision: "approved" } }, reviewer)
        expect(step1.ok).toBe(true)
        if (!step1.ok) return
        const signed = sub("f", { ownerEmail: "alice@x-gov.test", businessUnit: "noaa", fd: step1.formData })
        const step2 = raw(signed, { departmentApproval: DA }, deptAdmin)
        expect(step2.ok).toBe(true)
        if (step2.ok) expect(step2.formData.departmentApproval).toMatchObject({ byEmail: "dept@x-gov.test", at: NOW })
      })
    })

    it("ES2: a group decision is saved on a decided, signed-off member and an undecided one", () => {
      withTenant("es2", () => {
        const decided = rec()
        const undecided = sub("g", { ownerEmail: "bob@x-gov.test", businessUnit: "noaa", fd: { reviewStatus: "in_review", submitterEmail: "bob@x-gov.test", comments: [] } })
        for (const m of [decided, undecided]) {
          const r = raw(m, { rationalization: RA }, reviewer)
          expect(r.ok).toBe(true)
          if (r.ok) expect(r.formData.rationalization).toMatchObject({ decidedBy: "R", decidedAt: NOW })
        }
      })
    })
  })
})

// F7-1 (#344): nothing counts as the reviewer's answer until the reviewer chooses.
describe("authorizeWrite: reviewer decides (F7-1)", () => {
  const REFUSAL = "Add a one-line reason when your answer differs from Plumb's."
  const SNAP = { overall: "attention", functions: {}, rationale: "", flags: [] }
  // Plumb's rule says high impact (a ticked factor); the saved risk read is "attention".
  const base = () =>
    sub("r1", {
      ownerEmail: "alice@x-gov.test",
      businessUnit: "noaa",
      office: "nws",
      fd: {
        reviewStatus: "in_review",
        submitterEmail: "alice@x-gov.test",
        submitterOffice: "noaa",
        submitterSubOffice: "nws",
        comments: [],
        highImpactFactors: ["safety"],
        highImpact: "",
        rmfProfileSnapshot: SNAP,
      },
    })
  const reviewer = sess({ role: "reviewer", email: "r@x-gov.test", name: "Rita Reviewer", businessUnit: "noaa", office: "nws" })
  const admin = sess({ role: "admin", email: "a@x-gov.test", name: "Ann Admin" })
  const otherOffice = sess({ role: "reviewer", email: "o@x-gov.test", name: "O", businessUnit: "noaa", office: "nos" })
  const submitter = sess({ role: "submitter", email: "alice@x-gov.test", name: "Alice" })
  const write = (patch: Record<string, unknown>, session: SessionClaims, on = true, existing = base()) =>
    authorizeWrite({
      session,
      existing,
      formData: { ...(existing.formData as object), ...patch },
      now: NOW,
      bureauTier: true,
      departmentFinalApproval: false,
      reviewerDecides: on,
    })

  it("same as the suggestion: saved, no reason, stamped by the server (not the browser)", () => {
    const r = write({ highImpact: "high_impact", highImpactReview: { byName: "browser", byEmail: "b@x-gov.test", at: "browser-time" } }, reviewer)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.highImpactReview).toMatchObject({ byName: "Rita Reviewer", byEmail: "r@x-gov.test", at: NOW })
  })
  it("different with no reason: refused with the plain message", () => {
    expect(write({ highImpact: "not_high_impact" }, reviewer)).toMatchObject({ ok: false, error: REFUSAL })
  })
  it("different with a too-short reason: refused", () => {
    expect(write({ highImpact: "not_high_impact", highImpactReview: { reason: "no" } }, reviewer).ok).toBe(false)
  })
  it("different with a reason: saved with reason, server name and time", () => {
    const r = write({ highImpact: "not_high_impact", highImpactReview: { reason: "No decisions about people", at: "browser-time" } }, admin)
    expect(r.ok).toBe(true)
    if (r.ok)
      expect(r.formData.highImpactReview).toMatchObject({
        reason: "No decisions about people",
        byName: "Ann Admin",
        byEmail: "a@x-gov.test",
        at: NOW,
      })
  })
  it("a reviewer from another office is refused", () => {
    expect(write({ highImpact: "high_impact" }, otherOffice).ok).toBe(false)
  })

  // FIX-6 (#365): the lock and the reopen with the setting on.
  describe("a decided, signed-off record", () => {
    const signoff = { bureau: "noaa", decision: "approved", signedOffByName: "R", signedOffByEmail: "r@x-gov.test", signedOffAt: "t" }
    const decided = () => {
      const existing = base()
      existing.formData = { ...(existing.formData as object), reviewStatus: "approved", bureauSignoff: signoff, highImpact: "high_impact" } as any
      return existing
    }
    it("stays locked: changing the high-impact answer while it stays decided is refused with 409", () => {
      const r = write({ highImpact: "not_high_impact", highImpactReview: { reason: "No decisions about people" } }, admin, true, decided())
      expect(r).toMatchObject({ ok: false, status: 409 })
    })
    it("reopen with a reason: changing the high-impact answer is allowed", () => {
      const r = write(
        { reviewStatus: "in_review", highImpact: "not_high_impact", highImpactReview: { reason: "No decisions about people" } },
        admin,
        true,
        decided(),
      )
      expect(r.ok).toBe(true)
    })
    it("reopen without a reason: refused with 422 and the plain message", () => {
      const r = write({ reviewStatus: "in_review", highImpact: "not_high_impact" }, admin, true, decided())
      expect(r).toMatchObject({ ok: false, status: 422, error: REFUSAL })
    })
  })

  // F7-2 (#345): the fields save.
  const review = (entries: unknown[], extra: Record<string, unknown> = {}) => ({
    governanceCaptureReview: { entries, byName: "browser", byEmail: "b@x-gov.test", at: "browser-time", ...extra },
  })
  const chosen = (field: string, finalValue: string, extra: Record<string, unknown> = {}) => ({
    field, decision: "chosen", proposedValue: finalValue, finalValue, rationale: "", ...extra,
  })

  it("fields save: the server stamps name, email and time on the review, ignoring the browser", () => {
    const r = write({ topicArea: "other", ...review([chosen("topicArea", "other", { byName: "browser", at: "browser-time" })]) }, reviewer)
    expect(r.ok).toBe(true)
    if (r.ok) {
      const rev = r.formData.governanceCaptureReview as any
      expect(rev).toMatchObject({ byName: "Rita Reviewer", byEmail: "r@x-gov.test", at: NOW })
      expect(rev.entries[0]).toMatchObject({ field: "topicArea", decision: "chosen", byName: "Rita Reviewer", at: NOW })
    }
  })
  it("fields save: an earlier chosen entry keeps its own name and time", () => {
    const old = chosen("topicArea", "other", { byName: "Pat", at: "2026-11-01T00:00:00.000Z" })
    const existing = base()
    existing.formData = { ...(existing.formData as object), topicArea: "other", ...review([old]) } as any
    const r = write({ stageOfDevelopment: "pre_deployment", ...review([old, chosen("stageOfDevelopment", "pre_deployment")]) }, reviewer, true, existing)
    expect(r.ok).toBe(true)
    if (r.ok) {
      const entries = (r.formData.governanceCaptureReview as any).entries
      expect(entries[0]).toMatchObject({ byName: "Pat", at: "2026-11-01T00:00:00.000Z" })
      expect(entries[1]).toMatchObject({ byName: "Rita Reviewer", at: NOW })
    }
  })
  it("fields save: highImpact cannot be changed through it", () => {
    const r = write({ highImpact: "high_impact", ...review([chosen("topicArea", "other")]) }, reviewer)
    expect(r).toMatchObject({ ok: false, status: 403 })
  })
  it("fields save: a review entry for highImpact is refused", () => {
    const r = write({ ...review([chosen("highImpact", "high_impact")]) }, reviewer)
    expect(r).toMatchObject({ ok: false, status: 403 })
  })
  it("fields save, setting off: review is not re-stamped (as today)", () => {
    const r = write({ ...review([chosen("topicArea", "other")]) }, reviewer, false)
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.formData.governanceCaptureReview as any).byName).toBe("browser")
  })
  it("a submitter cannot write the fields review", () => {
    const r = write({ ...review([chosen("topicArea", "other")]) }, submitter)
    expect(r).toMatchObject({ ok: false, status: 403 })
  })
  it("a reason is asked for from the server's own suggestion, even when the browser sends a different one", () => {
    const r = write(
      {
        highImpact: "not_high_impact",
        highImpactFactors: [],
        highImpactReview: { suggested: "not_high_impact" },
        rmfProfileSnapshot: { ...SNAP, overall: "on_track" },
      },
      reviewer,
    )
    expect(r).toMatchObject({ ok: false, error: REFUSAL })
  })
  it("an unchanged saved answer is not re-stamped or re-checked", () => {
    const stamped = { byName: "Old", byEmail: "old@x-gov.test", at: "2026-01-01T00:00:00.000Z" }
    const existing = sub("r2", { ...base(), fd: { ...(base().formData as object), highImpact: "not_high_impact", highImpactReview: stamped } })
    const r = write({ comments: [] }, reviewer, true, existing)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.highImpactReview).toEqual(stamped)
  })
  it("a saved answer with no stamp reads as today and is left alone", () => {
    const existing = sub("r3", { ...base(), fd: { ...(base().formData as object), highImpact: "not_high_impact" } })
    const r = write({ comments: [] }, reviewer, true, existing)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.highImpactReview).toBeUndefined()
  })

  it("risk framework: an override without a reason is refused", () => {
    const review = { decision: "overridden", proposedOverall: "attention", overriddenOverall: "on_track" }
    expect(write({ rmfProfileReview: review }, reviewer)).toMatchObject({ ok: false, error: REFUSAL })
  })
  it("risk framework: an override with a reason is saved, stamped by the server", () => {
    const review = { decision: "overridden", proposedOverall: "on_track", overriddenOverall: "on_track", notes: "Controls already in place", byName: "browser", byEmail: "b@x-gov.test", at: "browser-time" }
    const r = write({ rmfProfileReview: review }, reviewer)
    expect(r.ok).toBe(true)
    if (r.ok)
      expect(r.formData.rmfProfileReview).toMatchObject({
        decision: "overridden",
        proposedOverall: "attention",
        notes: "Controls already in place",
        byName: "Rita Reviewer",
        byEmail: "r@x-gov.test",
        at: NOW,
      })
  })
  it("risk framework: a confirm needs no reason and is stamped by the server", () => {
    const r = write({ rmfProfileReview: { decision: "confirmed", proposedOverall: "attention", byName: "browser", at: "browser-time" } }, reviewer)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.rmfProfileReview).toMatchObject({ byName: "Rita Reviewer", byEmail: "r@x-gov.test", at: NOW })
  })
  it("risk framework: a reviewer from another office is refused", () => {
    expect(write({ rmfProfileReview: { decision: "confirmed", proposedOverall: "attention" } }, otherOffice).ok).toBe(false)
  })

  it("setting off: nothing is refused and nothing is stamped (as today)", () => {
    const r = write({ highImpact: "not_high_impact", rmfProfileReview: { decision: "overridden", proposedOverall: "attention", overriddenOverall: "on_track", byName: "browser", at: "browser-time" } }, reviewer, false)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.formData.highImpactReview).toBeUndefined()
      expect(r.formData.rmfProfileReview).toMatchObject({ byName: "browser", at: "browser-time" })
    }
  })

  describe("an idea's owner cannot write the reviewer's answers (all four tenants)", () => {
    const withTenant = (id: string, fn: () => void) => {
      const prev = process.env.NEXT_PUBLIC_TENANT
      process.env.NEXT_PUBLIC_TENANT = id
      try {
        fn()
      } finally {
        if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
        else process.env.NEXT_PUBLIC_TENANT = prev
      }
    }
    const asOwner = (patch: Record<string, unknown>) =>
      authorizeWrite({ session: submitter, existing: base(), formData: { ...(base().formData as object), ...patch }, now: NOW })
    for (const t of ["uspto", "doc", "dow", "es2"]) {
      it(`${t}: highImpact, its stamp and rmfProfileReview are refused`, () => {
        withTenant(t, () => {
          expect(asOwner({ highImpact: "not_high_impact" })).toMatchObject({ ok: false, status: 403 })
          expect(asOwner({ highImpactReview: { reason: "forged here ok" } })).toMatchObject({ ok: false, status: 403 })
          expect(asOwner({ rmfProfileReview: { decision: "confirmed", proposedOverall: "attention" } })).toMatchObject({ ok: false, status: 403 })
        })
      })
      it(`${t}: a new draft that carries the empty default highImpact is still allowed`, () => {
        withTenant(t, () => {
          const r = authorizeWrite({
            session: submitter,
            existing: null,
            formData: { highImpact: "", reviewStatus: "draft" },
            now: NOW,
          })
          expect(r.ok).toBe(true)
        })
      })
    }
  })
})

// FIX-9 (#388): the server, not the browser, picks the reviewer for a sent idea.
describe("authorizeWrite: the server routes the reviewer on a submitter send (FIX-9)", () => {
  const submitter = sess({ role: "submitter", email: "dana@x-gov.test" })
  const nora = { name: "Nora Quist", email: "nora@x-gov.test" }
  const route = (unit: string) => (unit === "atr" ? nora : null)
  const send = (existing: Submission | null, fd: Record<string, unknown>) =>
    authorizeWrite({ session: submitter, existing, formData: fd, now: NOW, reviewerForUnit: route })
  const idea = { submitterEmail: "dana@x-gov.test", submitterOffice: "atr", highImpact: "" }
  const stored = (status: string, extra: Record<string, unknown> = {}) =>
    sub("s", { ownerEmail: "dana@x-gov.test", fd: { ...idea, reviewStatus: status, ...extra } })

  it("a first send of a new idea is accepted and carries the routed reviewer", () => {
    const r = send(null, { ...idea, reviewStatus: "submitted" })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData).toMatchObject({ assignedReviewerName: "Nora Quist", assignedReviewerEmail: "nora@x-gov.test" })
  })
  it("a new idea with no status (the guided send) is routed too", () => {
    const r = send(null, { ...idea })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.assignedReviewerEmail).toBe("nora@x-gov.test")
  })
  it("moving a draft or needs_info record to submitted routes the reviewer", () => {
    for (const from of ["draft", "needs_info"]) {
      const r = send(stored(from), { ...idea, reviewStatus: "submitted" })
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.formData.assignedReviewerEmail).toBe("nora@x-gov.test")
    }
  })
  it("a draft save is not routed", () => {
    const r = send(null, { ...idea, reviewStatus: "draft" })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.assignedReviewerEmail).toBeUndefined()
  })
  it("a unit with no reviewer on file sends without one", () => {
    const r = send(null, { ...idea, submitterOffice: "none", reviewStatus: "submitted" })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.assignedReviewerEmail).toBeUndefined()
  })
  it("a reviewer already on the record is kept on a resend", () => {
    const keep = { assignedReviewerName: "Other", assignedReviewerEmail: "other@x-gov.test" }
    const r = send(stored("needs_info", keep), { ...idea, ...keep, reviewStatus: "submitted" })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.assignedReviewerEmail).toBe("other@x-gov.test")
  })
  it("a submitter who sends assignedReviewerEmail or Name is still refused", () => {
    expect(send(null, { ...idea, reviewStatus: "submitted", assignedReviewerEmail: "me@x-gov.test" })).toMatchObject({ ok: false, status: 403 })
    expect(send(null, { ...idea, reviewStatus: "submitted", assignedReviewerName: "Me" })).toMatchObject({ ok: false, status: 403 })
    expect(send(stored("draft"), { ...idea, reviewStatus: "submitted", assignedReviewerEmail: "me@x-gov.test" })).toMatchObject({ ok: false, status: 403 })
  })
  it("a reviewer can still reassign", () => {
    const reviewer = sess({ role: "reviewer", email: "nora@x-gov.test" })
    const existing = stored("submitted", { assignedReviewerEmail: "nora@x-gov.test" })
    const r = authorizeWrite({ session: reviewer, existing, formData: { ...idea, reviewStatus: "submitted", assignedReviewerEmail: "z@x-gov.test" }, now: NOW, reviewerForUnit: route })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData.assignedReviewerEmail).toBe("z@x-gov.test")
  })
  for (const t of ["uspto", "doc", "dow", "es2"]) {
    it(`${t}: the same first send is accepted`, () => {
      const prev = process.env.NEXT_PUBLIC_TENANT
      process.env.NEXT_PUBLIC_TENANT = t
      try {
        expect(send(null, { ...idea, reviewStatus: "submitted" }).ok).toBe(true)
      } finally {
        if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
        else process.env.NEXT_PUBLIC_TENANT = prev
      }
    })
  }
})

describe("authorizeWrite and nextStep (IB-1)", () => {
  const stored = { track: "buy", updatedAt: "t1", history: [] }
  const decided = sub("d", {
    ownerEmail: "me@x-gov.test", businessUnit: "noaa", status: "approved",
    fd: { submitterEmail: "me@x-gov.test", reviewStatus: "approved", bureauSignoff: { signedOffAt: "2026-11-01T00:00:00.000Z" }, nextStep: stored, comments: [] },
  })
  const admin = sess({ role: "admin" })

  it("a stale browser copy does not cause a 409 on an unrelated save, and the stored value is put back", () => {
    const fd = { ...(decided.formData as any), nextStep: { track: "to_decide" }, comments: [{ id: "n", body: "hi", authorRole: "admin", authorName: "A", createdAt: "x" }] }
    const r = authorizeWrite({ session: admin, existing: decided, formData: fd, now: NOW, bureauTier: true })
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.formData as any).nextStep).toEqual(stored)
  })
  it("a changed nextStep from the browser is never stored", () => {
    const fd = { ...(decided.formData as any), nextStep: { track: "stopped" } }
    const r = authorizeWrite({ session: admin, existing: decided, formData: fd, now: NOW, bureauTier: true })
    expect(r.ok).toBe(true)
    if (r.ok) expect((r.formData as any).nextStep).toEqual(stored)
  })
  it("with nothing stored, the key is dropped", () => {
    const none = sub("n", { ownerEmail: "me@x-gov.test", businessUnit: "noaa", status: "approved", fd: { submitterEmail: "me@x-gov.test", reviewStatus: "approved", bureauSignoff: { signedOffAt: "2026-11-01T00:00:00.000Z" }, comments: [] } })
    const fd = { ...(none.formData as any), nextStep: { track: "buy" } }
    const r = authorizeWrite({ session: admin, existing: none, formData: fd, now: NOW, bureauTier: true })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData).not.toHaveProperty("nextStep")
  })
  it("a submitter's save cannot add one either", () => {
    const mine = sub("m", { ownerEmail: "me@x-gov.test", fd: { submitterEmail: "me@x-gov.test", reviewStatus: "draft" } })
    const r = authorizeWrite({ session: sess({ role: "submitter" }), existing: mine, formData: { ...(mine.formData as any), nextStep: { track: "buy" } }, now: NOW })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.formData).not.toHaveProperty("nextStep")
  })
})
