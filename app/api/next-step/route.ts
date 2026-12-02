// POST /api/next-step  { submissionId, change }   (IB-1)
//   404 when the site's `investmentBoard` setting is off. Otherwise: session,
//   scope, approved-only and role rules (lib/serverAccess.ts), the change rules
//   (lib/nextSteps.ts), then writes `form_data.nextStep` and nothing else.
//   Returns { ok: true, nextStep }.

import { NextResponse } from "next/server"
import { getSupabaseAdmin, type DbSubmissionRow } from "@/lib/supabaseClient"
import { errToDetail } from "@/lib/errToDetail"
import { requireSession } from "@/lib/session/guard"
import { authorizeNextStep, investmentBoardEnabled } from "@/lib/serverAccess"
import { applyNextStepChange, readNextStep, type NextStepChange } from "@/lib/nextSteps"
import { getNotifier } from "@/lib/notifier"
import { notifyNextStepOwner } from "@/lib/nextStepNotify"
import type { Submission } from "@/lib/submissions"

export const dynamic = "force-dynamic"
export const revalidate = 0
export const fetchCache = "force-no-store"

const NO_STORE = { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" } as const

function fromRow(row: DbSubmissionRow) {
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

export async function POST(req: Request) {
  if (!investmentBoardEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_STORE })
  const guard = requireSession(req)
  if (!guard.ok) return guard.response
  try {
    const body = await req.json().catch(() => null)
    const { submissionId, change } = (body ?? {}) as { submissionId?: unknown; change?: unknown }
    if (!submissionId || typeof submissionId !== "string") {
      return NextResponse.json({ error: "Missing submissionId" }, { status: 400 })
    }
    if (!change || typeof change !== "object") {
      return NextResponse.json({ error: "Missing change" }, { status: 400 })
    }
    const supabase = getSupabaseAdmin()
    const { data: rows, error: lookupErr } = await supabase.from("submissions").select("*").eq("id", submissionId).limit(1)
    if (lookupErr) throw lookupErr
    const row = (rows || [])[0] as DbSubmissionRow | undefined
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_STORE })
    const existing = fromRow(row) as Submission

    const access = authorizeNextStep({ session: guard.session, existing, change: change as { type?: unknown } })
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status, headers: NO_STORE })

    const result = applyNextStepChange(
      readNextStep(existing),
      change as NextStepChange,
      { name: guard.session.name, email: guard.session.email },
      new Date().toISOString(),
    )
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE })

    const { error } = await supabase
      .from("submissions")
      .update({ form_data: { ...(row.form_data as Record<string, unknown>), nextStep: result.nextStep } })
      .eq("id", submissionId)
    if (error) throw error
    // IB-6: tell the owner when a next step is set. Never fails the save.
    if ((change as { type?: unknown }).type === "set_track") {
      const title = String((existing.formData as unknown as Record<string, unknown>)?.useCaseTitle || "An idea")
      await notifyNextStepOwner(getNotifier(), title, result.nextStep)
    }
    return NextResponse.json({ ok: true, nextStep: result.nextStep }, { headers: NO_STORE })
  } catch (error) {
    console.error("POST /api/next-step failed:", error)
    return NextResponse.json({ error: "Failed to save next step", detail: errToDetail(error) }, { status: 500 })
  }
}
