// Review workflow — submission lifecycle status + reviewer/submitter comments.
//
// DEMO STORAGE NOTE: for the Friday demo these live INSIDE form_data
// (form_data.reviewStatus, form_data.comments) so there is no schema change to
// apply. Owner and business unit are derived from the submitter info already in
// form_data. Post-demo, promote these to real columns + a submission_comments
// table and enforce ownership server-side (today the API returns all rows and
// scoping is done client-side — fine for a demo, not for production).

import type { Submission } from "@/lib/submissions"
import { getCachedUsers } from "@/lib/dataCache"
import { getTenant } from "@/lib/tenant"
import { STATUS_BADGE_CLASS } from "@/lib/statusTokens"

export type SubmissionStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "needs_info"
  | "approved"
  | "rejected"
  // FIX-28 (ES2): an idea closed into a combined idea. Set only by a combine.
  | "combined"

export type SubmissionComment = {
  id: string
  authorName: string
  authorRole: "submitter" | "reviewer" | "admin"
  body: string
  createdAt: string
}

// Order used for pipeline columns / counts on the reviewer home.
export const STATUS_ORDER: SubmissionStatus[] = [
  "submitted",
  "in_review",
  "needs_info",
  "approved",
  "rejected",
]

export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In review",
  needs_info: "Needs info",
  approved: "Approved",
  rejected: "Rejected",
  combined: "Combined",
}

/**
 * IB-6: the word shown for a status. Where the investment board is on (ES2),
 * "approved" reads "Cleared". The stored status stays `approved`. A missing
 * setting means off, so every other site keeps "Approved".
 */
export function statusLabel(status: SubmissionStatus, tenant: { features?: { investmentBoard?: boolean } } = getTenant()): string {
  return status === "approved" && tenant.features?.investmentBoard === true ? "Cleared" : STATUS_LABEL[status]
}

// Keystone status-badge classes (lib/statusTokens.ts) — mapped onto the DS's
// four-state governance vocabulary: in_review is "someone needs to look"
// (attention), needs_info/rejected are blocked (alert), approved is cleared
// (healthy), submitted/draft are awaiting action with no signal yet
// (neutral).
export function statusBadgeClasses(status: SubmissionStatus): string {
  switch (status) {
    case "in_review":
      return STATUS_BADGE_CLASS.attention
    case "needs_info":
    case "rejected":
      return STATUS_BADGE_CLASS.alert
    case "combined":
      return STATUS_BADGE_CLASS.neutral
    case "approved":
      return STATUS_BADGE_CLASS.healthy
    case "submitted":
    case "draft":
    default:
      return STATUS_BADGE_CLASS.neutral
  }
}

export function getStatus(s: Submission): SubmissionStatus {
  const v = (s.status || (s.formData as Record<string, unknown>)?.reviewStatus) as
    | SubmissionStatus
    | undefined
  return v && (STATUS_LABEL as Record<string, string>)[v] ? v : "submitted"
}

// Two-stage lifecycle (issue #160): a submission is a raw, unvetted *idea*
// until a reviewer approves it, at which point it becomes a vetted *use
// case*. Derived purely from the existing review status — no new field —
// so every submission that already has a status automatically has a stage.
// The OMB 34-field inventory, the M-25-21 minimum-practice block, and the
// RMF inputs (lib/submissionReadiness.ts's `governanceMissing`) are the
// vetting stage's concern, not the idea intake gate.
export type LifecycleStage = "idea" | "use_case"

export const LIFECYCLE_STAGE_LABEL: Record<LifecycleStage, string> = {
  idea: "Idea",
  use_case: "Use Case",
}

export function getLifecycleStage(s: Submission): LifecycleStage {
  return getStatus(s) === "approved" ? "use_case" : "idea"
}

// Keystone status-badge classes for the lifecycle badge — a use case (vetted)
// reads as the "healthy" state; an idea (still pre-vetting) is neutral, not
// attention/alert, since being an idea isn't itself a problem.
export function lifecycleStageBadgeClasses(stage: LifecycleStage): string {
  return stage === "use_case" ? STATUS_BADGE_CLASS.healthy : STATUS_BADGE_CLASS.neutral
}

export function getComments(s: Submission): SubmissionComment[] {
  const c = (s.formData as Record<string, unknown>)?.comments
  return Array.isArray(c) ? (c as SubmissionComment[]) : []
}

export function getOwnerEmail(s: Submission): string {
  return String(s.ownerEmail || (s.formData as Record<string, unknown>)?.submitterEmail || "").toLowerCase()
}

export function getBusinessUnit(s: Submission): string {
  return String(s.businessUnit || (s.formData as Record<string, unknown>)?.submitterOffice || "")
}

export function businessUnitLabel(unit: string): string {
  const opt = getTenant().unit.options.find((o) => o.value === unit)
  return opt ? opt.label : unit || "Unspecified"
}

export function getOffice(s: Submission): string {
  return String(s.office || (s.formData as Record<string, unknown>)?.submitterSubOffice || "")
}

// Label for an office, scoped to its parent bureau (offices are only unique
// within a bureau, e.g. "nws" could theoretically collide across bureaus).
export function officeLabel(unit: string, office: string): string {
  const bureau = getTenant().unit.options.find((o) => o.value === unit)
  const opt = bureau?.offices?.find((o) => o.value === office)
  return opt ? opt.label : office || "Unspecified"
}

// Role-scoped visibility. Submitters see only their own; reviewers/admins all
// unless bureau-scoped (see roll-down below).
// NOTE: the client calls this for display, but the security boundary is the
// server: GET /api/submissions and both exports apply this same function with
// the viewer taken from the verified session (lib/serverAccess.ts, SEC-2).
export function visibleSubmissions(
  all: Submission[],
  viewer: { role: string; email?: string; businessUnit?: string; office?: string } | null,
): Submission[] {
  if (!viewer) return []
  if (viewer.role === "submitter") {
    const me = (viewer.email || "").toLowerCase()
    return all.filter((s) => getOwnerEmail(s) === me)
  }
  // Roll-down: a bureau-scoped reviewer (e.g., a bureau deputy CIO) or a
  // bureau-scoped admin (e.g., a bureau's own admin) sees only their own
  // business unit; an office-scoped viewer within that bureau (e.g.,
  // NOAA/NWS) is narrowed further to their office. The Office of the
  // Secretary (business_unit === "os"), department-level admins (no unit),
  // and reviewers without a unit are the only cross-bureau views (the
  // roll-up) — an admin's bureau assignment hard-limits them just like a
  // reviewer's.
  const bureauScoped = viewer.role === "reviewer" || (viewer.role === "admin" && viewer.businessUnit !== "os")
  if (bureauScoped && viewer.businessUnit) {
    const inBureau = all.filter((s) => getBusinessUnit(s) === viewer.businessUnit)
    if (viewer.office) {
      return inBureau.filter((s) => getOffice(s) === viewer.office)
    }
    return inBureau
  }
  return all
}

export function getAssigneeName(s: Submission): string {
  return String((s.formData as Record<string, unknown>)?.assignedReviewerName || "")
}

export function getAssigneeEmail(s: Submission): string {
  return String((s.formData as Record<string, unknown>)?.assignedReviewerEmail || "")
}

// The reviewer responsible for a business unit (role=reviewer, matching unit).
export function assigneeForBusinessUnit(unit: string): { name: string; email: string } | null {
  if (!unit) return null
  const r = getCachedUsers().find((u) => u.role === "reviewer" && u.businessUnit === unit)
  return r ? { name: r.name, email: r.email } : null
}
