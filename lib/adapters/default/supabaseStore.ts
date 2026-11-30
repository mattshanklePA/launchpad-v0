/*
 * LaunchPad — (c) 2026 Packaged Agile, LLC. All rights reserved.
 * Proprietary and confidential. Default adapter; not for redistribution.
 */

import type { FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"
import type { SubmissionStore } from "@/lib/ports/store"
import { getCachedSubmissions, setCachedSubmissions, isSubmissionsTruncated } from "@/lib/dataCache"
import type { SubmissionComment, SubmissionStatus } from "@/lib/reviewWorkflow"
import { migrateFormData } from "@/lib/formDataMigrations"
import { getTenant } from "@/lib/tenant"
import { buildRmfProfileSnapshotPatch } from "@/lib/rmfProfileReview"

function generateId(): string {
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Synchronous read from the in-memory cache populated by DataProvider.
 * Returns empty array until DataProvider's first fetch completes.
 */
function getSubmissions(): Submission[] {
  // F4-4 (#305): no cap. The server stopped capping at 50 in #231; a cap here
  // made the home screen disagree with the landing page above 50 ideas.
  return getCachedSubmissions().map((s) => ({
    id: s.id,
    submittedAt: s.submittedAt,
    formData: migrateFormData(s.formData) as FormData,
    status: s.status,
    ownerEmail: s.ownerEmail,
    businessUnit: s.businessUnit,
    office: s.office,
  }))
}

async function saveSubmission(formData: FormData): Promise<Submission> {
  // FIX-9 (#388): the server picks the reviewer (lib/serverAccess.ts). The
  // browser sends none; a submitter who sends one is refused.
  const withAssignee: FormData = formData

  // NIST AI RMF profile propose-then-confirm (lib/rmfProfileReview.ts,
  // Roadmap #22 story 4) — computed once here, at submission, and shown to
  // reviewers as a proposal they confirm or override; never recomputed
  // silently afterward. Tenant-gated so non-RMF tenants (USPTO/DoW) never
  // carry this extra data.
  const tenant = getTenant()
  const withRmf: FormData = tenant.features.rmf
    ? ({ ...withAssignee, ...buildRmfProfileSnapshotPatch(withAssignee, tenant) } as FormData)
    : withAssignee

  const submission: Submission = {
    id: generateId(),
    submittedAt: new Date().toISOString(),
    formData: withRmf,
  }
  // FIX-8 (#384): a write the server did not accept must not look like a send.
  // Throw, so the form keeps the draft and says so, instead of clearing it and
  // opening a sent page for an idea that was never stored.
  let res: Response
  try {
    res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submission),
    })
  } catch (error) {
    console.error("Save submission threw:", error)
    throw error instanceof Error ? error : new Error("Save submission failed")
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    console.error("Save submission failed:", body)
    throw new Error(`Save submission failed (${res.status})`)
  }
  // Put the new record in the cache the detail page reads synchronously.
  // Without this the page the submitter lands on next says "Submission
  // not found" until something refetches (issue #268). Mirrors the
  // owner/unit/office columns the server derives from the same fields.
  const routed = await res.json().catch(() => ({}))
  const reviewer = routed?.assignedReviewer
  const cachedFormData: Record<string, unknown> = reviewer?.email
    ? { ...(withRmf as Record<string, unknown>), assignedReviewerName: reviewer.name, assignedReviewerEmail: reviewer.email }
    : (withRmf as Record<string, unknown>)
  const fd = cachedFormData
  setCachedSubmissions(
    [
      {
        id: submission.id,
        submittedAt: submission.submittedAt,
        formData: cachedFormData,
        ownerEmail: fd.submitterEmail ? String(fd.submitterEmail).toLowerCase() : undefined,
        businessUnit: (fd.submitterOffice as string) || undefined,
        office: (fd.submitterSubOffice as string) || undefined,
      },
      ...getCachedSubmissions(),
    ],
    isSubmissionsTruncated(),
  )
  return submission
}

async function clearSubmissions(): Promise<void> {
  try {
    const res = await fetch("/api/submissions", { method: "DELETE" })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      console.error("Clear submissions failed:", body)
    }
  } catch (error) {
    console.error("Clear submissions threw:", error)
  }
}

async function patchSubmissionFormData(id: string, patch: Record<string, unknown>): Promise<boolean> {
  const existing = getCachedSubmissions().find((s) => s.id === id)
  if (!existing) return false
  const mergedFormData = { ...(existing.formData as Record<string, unknown>), ...patch }
  try {
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, submittedAt: existing.submittedAt, formData: mergedFormData }),
    })
    return res.ok
  } catch (error) {
    console.error("patchSubmissionFormData threw:", error)
    return false
  }
}

async function setSubmissionStatus(id: string, status: SubmissionStatus): Promise<boolean> {
  return patchSubmissionFormData(id, { reviewStatus: status })
}

async function addSubmissionComment(
  id: string,
  comment: SubmissionComment,
  status?: SubmissionStatus,
): Promise<boolean> {
  const existing = getCachedSubmissions().find((s) => s.id === id)
  if (!existing) return false
  const fd = existing.formData as Record<string, unknown>
  const comments = Array.isArray(fd.comments) ? (fd.comments as SubmissionComment[]) : []
  const patch: Record<string, unknown> = { comments: [...comments, comment] }
  if (status) patch.reviewStatus = status
  return patchSubmissionFormData(id, patch)
}

/** Default SubmissionStore: Supabase via /api/submissions. */
export const supabaseStore: SubmissionStore = {
  getSubmissions,
  saveSubmission,
  clearSubmissions,
  patchSubmissionFormData,
  setSubmissionStatus,
  addSubmissionComment,
}
