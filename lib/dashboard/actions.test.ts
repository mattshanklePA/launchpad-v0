import { describe, it, expect, beforeEach } from "vitest"
import { getDashboardActions, buildNotificationBatch, type DashboardAction } from "@/lib/dashboard/actions"
import type { DashboardScope } from "@/lib/dashboard/scope"
import { setCachedUsers, type CachedUser } from "@/lib/dataCache"
import { doc } from "@/lib/tenant/doc"
import { uspto } from "@/lib/tenant/uspto"
import { businessUnitLabel } from "@/lib/reviewWorkflow"
import type { Submission } from "@/lib/submissions"

type SubInput = {
  id: string
  businessUnit: string
  office?: string
  status?: string
  ownerEmail?: string
  useCaseTitle?: string
  assignedReviewerName?: string
  assignedReviewerEmail?: string
  bureauSignoff?: { bureau: string; decision: "approved" | "rejected"; signedOffByName: string; signedOffByEmail: string; signedOffAt: string }
}

function sub(p: SubInput): Submission {
  return {
    id: p.id,
    submittedAt: new Date(0).toISOString(),
    status: p.status,
    businessUnit: p.businessUnit,
    office: p.office,
    ownerEmail: p.ownerEmail,
    formData: {
      useCaseTitle: p.useCaseTitle ?? `Idea ${p.id}`,
      submitterEmail: p.ownerEmail ?? "",
      ...(p.assignedReviewerName ? { assignedReviewerName: p.assignedReviewerName } : {}),
      ...(p.assignedReviewerEmail ? { assignedReviewerEmail: p.assignedReviewerEmail } : {}),
      ...(p.bureauSignoff ? { bureauSignoff: p.bureauSignoff } : {}),
    } as any,
  }
}

function user(p: Partial<CachedUser>): CachedUser {
  return {
    id: p.id || `u-${p.email}`,
    email: p.email || "",
    name: p.name || "",
    role: p.role || "reviewer",
    businessUnit: p.businessUnit ?? null,
    office: p.office ?? null,
    createdAt: new Date(0).toISOString(),
  }
}

const DEPT: DashboardScope = { level: "department" }
const NOAA: DashboardScope = { level: "bureau", businessUnit: "noaa" }

beforeEach(() => {
  // assigneeForBusinessUnit (lib/reviewWorkflow.ts) reads this cache — one
  // on-file reviewer per bureau used across the suite below.
  setCachedUsers([
    user({ email: "noaa.reviewer@doc.gov", name: "Noaa Reviewer", role: "reviewer", businessUnit: "noaa" }),
  ])
})

describe("getDashboardActions", () => {
  it("derives a needs_info action for a submission waiting on the submitter, never auto-sendable", () => {
    // Also assignee-less, so this also qualifies as "unassigned" (see the
    // "surfaces every kind together" test below) — assign a reviewer to
    // isolate the needs_info action on its own.
    const s = sub({
      id: "s1",
      businessUnit: "noaa",
      status: "needs_info",
      useCaseTitle: "Chatbot triage",
      assignedReviewerName: "A",
      assignedReviewerEmail: "a@doc.gov",
    })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({ kind: "needs_info", submissionId: "s1", canAutoSend: false })
    expect(actions[0].message).toContain("Chatbot triage")
    expect(actions[0].recipientEmail).toBeUndefined()
  })

  it("derives an unassigned action for an active submission with no reviewer on file", () => {
    const s = sub({ id: "s2", businessUnit: "noaa", status: "submitted" })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({ kind: "unassigned", submissionId: "s2", canAutoSend: false })
  })

  it("does not flag a submission as unassigned once it has an assignee", () => {
    const s = sub({ id: "s3", businessUnit: "noaa", status: "submitted", assignedReviewerName: "A", assignedReviewerEmail: "a@doc.gov" })
    expect(getDashboardActions(DEPT, [s], doc)).toEqual([])
  })

  it("does not flag a terminal (approved/rejected/draft) submission as unassigned", () => {
    const approved = sub({ id: "s4", businessUnit: "noaa", status: "approved", bureauSignoff: { bureau: "noaa", decision: "approved", signedOffByName: "A", signedOffByEmail: "a@doc.gov", signedOffAt: "2026-01-01" } })
    const rejected = sub({ id: "s5", businessUnit: "noaa", status: "rejected" })
    expect(getDashboardActions(DEPT, [approved, rejected], doc)).toEqual([])
  })

  it("derives a sign-off nudge action for an approved submission with no bureau sign-off, auto-sendable when a bureau reviewer is on file", () => {
    const s = sub({ id: "s6", businessUnit: "noaa", status: "approved" })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({
      kind: "signoff_nudge",
      submissionId: "s6",
      canAutoSend: true,
      recipientName: "Noaa Reviewer",
      recipientEmail: "noaa.reviewer@doc.gov",
    })
  })

  it("keeps a sign-off nudge as a draft when no reviewer is on file for the bureau", () => {
    const s = sub({ id: "s7", businessUnit: "nist", status: "approved" })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({ kind: "signoff_nudge", canAutoSend: false })
    expect(actions[0].recipientEmail).toBeUndefined()
  })

  it("prefers the submission's own assigned reviewer over the bureau's default one", () => {
    const s = sub({
      id: "s8",
      businessUnit: "noaa",
      status: "approved",
      assignedReviewerName: "Direct Assignee",
      assignedReviewerEmail: "direct@doc.gov",
    })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions[0]).toMatchObject({ recipientName: "Direct Assignee", recipientEmail: "direct@doc.gov", canAutoSend: true })
  })

  it("never derives sign-off actions for a tenant with no bureau tier (USPTO)", () => {
    const s = sub({ id: "s9", businessUnit: "patents", status: "approved" })
    expect(getDashboardActions(DEPT, [s], uspto)).toEqual([])
  })

  it("is scope-correct: a bureau-scoped viewer never gets another bureau's action item", () => {
    const noaaItem = sub({ id: "n1", businessUnit: "noaa", status: "needs_info", assignedReviewerName: "A", assignedReviewerEmail: "a@doc.gov" })
    const censusItem = sub({ id: "c1", businessUnit: "census", status: "needs_info", assignedReviewerName: "B", assignedReviewerEmail: "b@doc.gov" })
    const actions = getDashboardActions(NOAA, [noaaItem, censusItem], doc)
    expect(actions.map((a) => a.submissionId)).toEqual(["n1"])
  })

  it("keeps Commerce's sign-off message word-for-word", () => {
    const s = sub({ id: "s11", businessUnit: "noaa", status: "approved", useCaseTitle: "Chatbot triage" })
    // `businessUnitLabel` resolves against the *active* tenant, not the one
    // passed here. This test is about Commerce, so it activates doc: a real
    // Commerce deployment prints the bureau's full name (the earlier "(noaa)"
    // in this assertion was only the raw code a uspto-default run falls back
    // to). Only the tier noun after it is ISS-2's concern.
    const previous = process.env.NEXT_PUBLIC_TENANT
    process.env.NEXT_PUBLIC_TENANT = "doc"
    try {
      const [action] = getDashboardActions(DEPT, [s], doc)
      expect(action.message).toBe(
        `"Chatbot triage" (${businessUnitLabel("noaa")}) was approved and is awaiting bureau sign-off from Noaa Reviewer.`,
      )
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_TENANT
      else process.env.NEXT_PUBLIC_TENANT = previous
    }
  })

  // ISS-2 regression. `tenantHasBureauTier()` gates *whether* this action is
  // derived, not *what words* it uses — a tenant whose `unit.options` declare
  // `focusAreas` (ES2) passes that gate, so the hardcoded "bureau sign-off"
  // this replaces would have been the first sentence an ES2 admin read on the
  // Action Center (PR #152 made it the admin landing surface).
  it("uses a non-Commerce bureau-tier tenant's own tier vocabulary in the sign-off message", () => {
    const es2 = {
      ...doc,
      id: "es2",
      tierLabels: {
        department: "Command",
        unit: "Directorate",
        unitPlural: "Directorates",
        subUnit: "Branch",
        subUnitPlural: "Branches",
      },
    }
    const s = sub({ id: "s12", businessUnit: "noaa", status: "approved", useCaseTitle: "Readiness triage" })
    const [action] = getDashboardActions(DEPT, [s], es2)
    expect(action.kind).toBe("signoff_nudge")
    expect(action.message).toContain("awaiting directorate sign-off")
    expect(action.message).not.toMatch(/bureau/i)
    // Internal field names are not display copy and must not follow the swap.
    expect(action.bureau).toBe("noaa")
  })

  it("surfaces every kind together for a submission that qualifies for more than one", () => {
    // Not realistic (needs_info + unassigned can't both hold for one row given
    // status, but unassigned + no assignee is exactly what needs_info also
    // triggers when status is needs_info) — a needs_info, unassigned submission
    // gets both action kinds since they answer different questions.
    const s = sub({ id: "s10", businessUnit: "noaa", status: "needs_info" })
    const actions = getDashboardActions(DEPT, [s], doc)
    expect(actions.map((a) => a.kind).sort()).toEqual(["needs_info", "unassigned"])
  })
})

describe("buildNotificationBatch", () => {
  function action(overrides: Partial<DashboardAction>): DashboardAction {
    return {
      id: "a",
      kind: "signoff_nudge",
      submissionId: "s",
      submissionTitle: "Idea",
      bureau: "noaa",
      bureauLabel: "NOAA",
      severity: "critical",
      message: "message",
      canAutoSend: true,
      ...overrides,
    }
  }

  it("returns null when nothing in the batch may auto-send", () => {
    expect(buildNotificationBatch([action({ canAutoSend: false })])).toBeNull()
  })

  it("joins only the sendable messages and counts them", () => {
    const batch = buildNotificationBatch([
      action({ id: "a1", message: "one", canAutoSend: true }),
      action({ id: "a2", message: "two", canAutoSend: false }),
      action({ id: "a3", message: "three", canAutoSend: true }),
    ])
    expect(batch).toEqual({ message: "one\nthree", count: 2 })
  })

  it("is null for an empty batch", () => {
    expect(buildNotificationBatch([])).toBeNull()
  })
})

// IB-6: the home lead item for cleared ideas with no next step
import { es2 as es2Board } from "@/lib/tenant/es2"
import { buildActionItems } from "@/components/dashboard/department-dashboard-data"
import { getDashboardMetrics } from "@/lib/dashboard/metrics"

describe("IB-6 next-step action", () => {
  const dept = { level: "department" } as DashboardScope
  const cleared = (id: string, withStep = false): Submission => {
    const s = sub({ id, businessUnit: "atr", status: "approved" })
    ;(s.formData as any).reviewStatus = "approved"
    ;(s as any).statusChangedAt = "2026-11-20T15:00:00.000Z"
    if (withStep) (s.formData as any).nextStep = { track: "buy", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: null, decidedAt: "2026-11-25T15:00:00.000Z", updatedAt: "2026-11-25T15:00:00.000Z", suggested: null, history: [] }
    return s
  }
  const now = "2026-12-02T15:00:00.000Z"
  it("appears on ES2 only for cleared ideas with no next step", () => {
    const subs = [cleared("a"), cleared("b"), cleared("c", true)]
    const acts = getDashboardActions(dept, subs, es2Board, now).filter((a) => a.kind === "next_step_needed")
    expect(acts).toHaveLength(2)
    const items = buildActionItems(getDashboardMetrics(dept, subs, es2Board), false, getDashboardActions(dept, subs, es2Board, now), es2Board)
    expect(items[0].id).toBe("next-step-needed")
    expect(items[0].title).toMatch(/^2 cleared ideas need a next step$/)
    expect(items[0].description).toMatch(/^Oldest waiting \d+ days?\. Plumb suggests a step for each\.$/)
    expect(items[0].actionLabel).toBe("Open the board")
    expect(items[0].href).toBe("/decisions?track=to_decide")
  })
  it("does not appear when nothing waits", () => {
    expect(getDashboardActions(dept, [cleared("c", true)], es2Board, now).some((a) => a.kind === "next_step_needed")).toBe(false)
  })
  it("never appears on other sites", () => {
    expect(getDashboardActions(dept, [cleared("a")], doc, now).some((a) => a.kind === "next_step_needed")).toBe(false)
    expect(getDashboardActions(dept, [cleared("a")], uspto, now).some((a) => a.kind === "next_step_needed")).toBe(false)
  })
})
