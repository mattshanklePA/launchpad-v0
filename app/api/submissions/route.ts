// /api/submissions
//   GET    → list the submissions the caller may see (visibleSubmissions with
//            the verified session), newest first, all of them (paged; safety ceiling
//            of 5,000 logs a warning and returns truncated: true)
//   POST   → insert/update one (body: { id, submittedAt, formData }); authorized
//            and decision-time-stamped on the server (lib/serverAccess.ts)
//   DELETE → wipe all, and the saved Plumb reads with them (admin "Clear All Submissions" / Reset Demo Data)
//
// All operations use the server-side admin client which bypasses RLS.

import { NextResponse } from "next/server"
import { getSupabaseAdmin, type DbSubmissionRow } from "@/lib/supabaseClient"
import { errToDetail } from "@/lib/errToDetail"
import { fetchAllSubmissionRows } from "@/lib/fetchAllSubmissionRows"
import { requireSession } from "@/lib/session/guard"
import { alreadyHaveEnabled, authorizeWrite, visibleToSession } from "@/lib/serverAccess"
import { OPEN_STATUSES } from "@/lib/alreadyHave"
import { getStatus } from "@/lib/reviewWorkflow"
import type { Submission } from "@/lib/submissions"
import { getTenant } from "@/lib/tenant"
import { pickUnitReviewer } from "@/lib/pickUnitReviewer"

export const dynamic = "force-dynamic" // never cache list reads
export const revalidate = 0
export const fetchCache = "force-no-store"

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
} as const

type ApiSubmission = {
  id: string
  submittedAt: string
  formData: Record<string, unknown>
  status?: string
  ownerEmail?: string
  businessUnit?: string
  office?: string
}

function fromRow(row: DbSubmissionRow): ApiSubmission {
  return {
    id: row.id,
    submittedAt: row.submitted_at,
    formData: row.form_data,
    status: row.status ?? undefined,
    ownerEmail: row.owner_email ?? undefined,
    businessUnit: row.business_unit ?? undefined,
    office: row.office ?? undefined,
  }
}

export async function GET(req: Request) {
  const guard = requireSession(req)
  if (!guard.ok) return guard.response
  try {
    const supabase = getSupabaseAdmin()
    // Every row (paged past the server's per-request max), up to a high safety
    // ceiling. Hitting the ceiling logs a warning and sets `truncated`.
    const { rows, truncated } = await fetchAllSubmissionRows(supabase)
    const submissions = visibleToSession(
      rows.map((row) => fromRow(row) as Submission),
      guard.session,
    ) as ApiSubmission[]
    return NextResponse.json({ submissions, truncated }, { headers: NO_STORE })
  } catch (error) {
    console.error("GET /api/submissions failed:", error)
    return NextResponse.json(
      { error: "Failed to fetch submissions", detail: errToDetail(error) },
      { status: 500 },
    )
  }
}

export async function POST(req: Request) {
  const guard = requireSession(req)
  if (!guard.ok) return guard.response
  try {
    const body = await req.json()
    const { id, submittedAt, formData } = body
    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Missing id" }, { status: 400 })
    }
    if (!formData || typeof formData !== "object") {
      return NextResponse.json({ error: "Missing formData" }, { status: 400 })
    }
    const supabase = getSupabaseAdmin()

    // Authorize against the stored record (not anything the browser claims) and
    // let the server stamp decision times.
    const { data: existingRows, error: lookupErr } = await supabase
      .from("submissions")
      .select("*")
      .eq("id", id)
      .limit(1)
    if (lookupErr) throw lookupErr
    const existingRow = (existingRows || [])[0] as DbSubmissionRow | undefined
    // Only when the write carries a `reuseCheck` (F9-2a) and the site has the
    // setting on (FIX-10): load the approved ideas so the server can look up each
    // id itself. With the setting off the answer is dropped and nothing is loaded.
    const alreadyHave = alreadyHaveEnabled()
    let approvedIdeas: Submission[] | undefined
    if (alreadyHave && (formData as Record<string, unknown>).reuseCheck !== undefined) {
      const { rows } = await fetchAllSubmissionRows(supabase)
      const all = rows.map((r) => fromRow(r) as Submission)
      // FIX-11: an open idea the sender may already see can be named too.
      approvedIdeas = [
        ...all.filter((s) => getStatus(s) === "approved"),
        ...visibleToSession(all.filter((s) => OPEN_STATUSES.includes(getStatus(s))), guard.session),
      ]
    }
    // FIX-9 (#388): the reviewer on file for the idea's unit (the first reviewer
    // created for it, the same one the browser used to pick). Looked up only for
    // a submitter's send; authorizeWrite decides whether to use it.
    let reviewerForUnit: ((unit: string) => { name: string; email: string } | null) | undefined
    const unit = (formData as Record<string, unknown>).submitterOffice
    if (guard.session.role === "submitter" && typeof unit === "string" && unit) {
      const { data: reviewers, error: reviewerErr } = await supabase
        .from("users")
        // FIX-45: the office column is read on ES2 only; other sites' queries are unchanged.
        .select((getTenant().features.cockpitLook ? "name,email,office" : "name,email") as string)
        .eq("role", "reviewer")
        .eq("business_unit", unit)
        .order("created_at", { ascending: true })
        .limit(getTenant().features.cockpitLook ? 20 : 1)
      if (reviewerErr) throw reviewerErr
      // FIX-45 (ES2): the office's own reviewer first; other sites keep the first one on file.
      const r = pickUnitReviewer((reviewers || []) as unknown as { name: string; email: string; office?: string | null }[], !!getTenant().features.cockpitLook)
      reviewerForUnit = (u) => (r && u === unit ? r : null)
    }
    const decision = authorizeWrite({
      alreadyHave,
      approvedIdeas,
      reviewerForUnit,
      session: guard.session,
      existing: existingRow ? (fromRow(existingRow) as Submission) : null,
      formData: formData as Record<string, unknown>,
      now: new Date().toISOString(),
    })
    if (!decision.ok) {
      return NextResponse.json({ error: decision.error }, { status: decision.status, headers: NO_STORE })
    }
    const authorizedFormData = decision.formData

    const { error } = await supabase.from("submissions").upsert({
      id,
      // An existing record keeps its original timestamp.
      submitted_at: existingRow?.submitted_at || submittedAt || new Date().toISOString(),
      form_data: authorizedFormData,
    })
    if (error) throw error

    // Best-effort sync of the workflow columns. These exist only after the
    // review-workflow migration is applied; until then this update no-ops
    // and form_data remains the source of truth. `office` is newer still (the
    // office-hierarchy migration) — if it's missing, the combined update
    // fails wholesale and status/owner/business_unit never sync either, so
    // retry without it rather than swallowing the whole update.
    try {
      const fd = authorizedFormData as Record<string, any>
      const columns = {
        status: fd.reviewStatus || "submitted",
        owner_email: fd.submitterEmail ? String(fd.submitterEmail).toLowerCase() : null,
        business_unit: fd.submitterOffice || null,
        office: fd.submitterSubOffice || null,
      }
      const { error: colErr } = await supabase.from("submissions").update(columns).eq("id", id)
      if (colErr) {
        console.warn("workflow column sync (with office) skipped:", colErr.message)
        const withoutOffice: Record<string, unknown> = { ...columns }
        delete withoutOffice.office
        const { error: fallbackErr } = await supabase
          .from("submissions")
          .update(withoutOffice)
          .eq("id", id)
        if (fallbackErr) console.warn("workflow column sync skipped:", fallbackErr.message)
      }
    } catch (e) {
      console.warn("workflow column sync threw:", e)
    }

    const assignedReviewer = authorizedFormData.assignedReviewerEmail
      ? { name: authorizedFormData.assignedReviewerName, email: authorizedFormData.assignedReviewerEmail }
      : undefined
    // FIX-10: the stored formData goes back to the person who just wrote it, so
    // their copy matches what the server kept. Nothing else is added.
    return NextResponse.json({ ok: true, assignedReviewer, formData: authorizedFormData })
  } catch (error) {
    console.error("POST /api/submissions failed:", error)
    return NextResponse.json(
      { error: "Failed to save submission", detail: errToDetail(error) },
      { status: 500 },
    )
  }
}

export async function DELETE(req: Request) {
  const guard = requireSession(req, { role: "admin" })
  if (!guard.ok) return guard.response
  try {
    const supabase = getSupabaseAdmin()
    // Delete everything. Using neq on a column that always exists; Supabase
    // requires a WHERE clause on DELETE so .neq("id", "") matches all rows.
    const { error } = await supabase.from("submissions").delete().neq("id", "")
    if (error) throw error
    // FIX-5 (#352): saved Plumb reads go with the ideas they belong to. A site
    // where the plumb_reads table does not exist yet is not an error.
    try {
      const { error: readsErr } = await supabase.from("plumb_reads").delete().neq("submission_id", "")
      if (readsErr) console.warn("[plumbRead] clear skipped:", readsErr.message)
    } catch (e) {
      console.warn("[plumbRead] clear skipped:", e instanceof Error ? e.message : e)
    }
    // FIX-28 (ES2): Updates go too. A site with no `updates` table is not an error.
    try {
      const { error: updatesErr } = await supabase.from("updates").delete().neq("id", "00000000-0000-0000-0000-000000000000")
      if (updatesErr) console.warn("[updates] clear skipped:", updatesErr.message)
    } catch (e) {
      console.warn("[updates] clear skipped:", e instanceof Error ? e.message : e)
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("DELETE /api/submissions failed:", error)
    return NextResponse.json(
      { error: "Failed to clear submissions", detail: errToDetail(error) },
      { status: 500 },
    )
  }
}
