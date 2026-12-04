// /api/combine (FIX-28, ES2)
//   POST → combine a duplicate group into one idea, keep it separate, or undo.
//          Body: { action, clusterId, leadId?, title?, reason? }.
// The rules live in lib/combineServer.ts; this file only wires the database,
// the people list and the notifier. Reviewer or admin; a site with no combine
// answers 404.

import { NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { getSupabaseAdmin, type DbSubmissionRow } from "@/lib/supabaseClient"
import { errToDetail } from "@/lib/errToDetail"
import { fetchAllSubmissionRows } from "@/lib/fetchAllSubmissionRows"
import { submissionFromRow } from "@/lib/submissionFromRow"
import { requireSession } from "@/lib/session/guard"
import { visibleToSession } from "@/lib/serverAccess"
import { getNotifier } from "@/lib/notifier"
import { getTenant } from "@/lib/tenant"
import { runCombine, type CombineIO, type CombineRequest } from "@/lib/combineServer"

export const dynamic = "force-dynamic"
const NO_STORE = { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" } as const

export async function POST(req: Request) {
  const guard = requireSession(req, { role: ["admin", "reviewer"] })
  if (!guard.ok) return guard.response
  try {
    const body = (await req.json()) as CombineRequest
    if (!body || !["combine", "keep_separate", "undo"].includes(body.action) || typeof body.clusterId !== "string") {
      return NextResponse.json({ error: "Missing action or group" }, { status: 400 })
    }
    const supabase = getSupabaseAdmin()
    const io: CombineIO = {
      async loadSubmissions() {
        const { rows } = await fetchAllSubmissionRows(supabase)
        return rows.map((r) => submissionFromRow(r as DbSubmissionRow))
      },
      async loadUsers() {
        const { data, error } = await supabase.from("users").select("email,name,role,business_unit,office")
        if (error) throw error
        return (data || []).map((u: any) => ({ email: u.email, name: u.name, role: u.role, businessUnit: u.business_unit, office: u.office }))
      },
      async save(id, submittedAt, patch) {
        const { data, error: lookupErr } = await supabase.from("submissions").select("*").eq("id", id).limit(1)
        if (lookupErr) throw lookupErr
        const existing = (data || [])[0] as DbSubmissionRow | undefined
        const merged: Record<string, unknown> = { ...(existing?.form_data ?? {}), ...patch }
        for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
        const { error } = await supabase.from("submissions").upsert({ id, submitted_at: existing?.submitted_at || submittedAt, form_data: merged })
        if (error) throw error
        const fd = merged as Record<string, any>
        const columns = {
          status: fd.reviewStatus || "submitted",
          owner_email: fd.submitterEmail ? String(fd.submitterEmail).toLowerCase() : null,
          business_unit: fd.submitterOffice || null,
          office: fd.submitterSubOffice || null,
        }
        const { error: colErr } = await supabase.from("submissions").update(columns).eq("id", id)
        if (colErr) {
          const { office: _office, ...withoutOffice } = columns
          const { error: again } = await supabase.from("submissions").update(withoutOffice).eq("id", id)
          if (again) console.warn("workflow column sync skipped:", again.message)
        }
      },
      async remove(id) {
        const { error } = await supabase.from("submissions").delete().eq("id", id)
        if (error) throw error
      },
      async addUpdates(rows) {
        if (rows.length === 0) return
        const { error } = await supabase.from("updates").insert(
          rows.map((r) => ({ email: r.email, kind: r.kind, title: r.title, body: r.body, why: r.why, link: r.link, link_label: r.linkLabel, submission_id: r.submissionId ?? null })),
        )
        if (error) throw error
      },
      getNotifier,
      inScope: (members) => visibleToSession(members, guard.session).length === members.length,
      now: () => new Date(),
      newId: () => `combined-${randomUUID().slice(0, 8)}`,
    }
    const result = await runCombine(body, { name: guard.session.name, email: guard.session.email, role: guard.session.role }, io, getTenant())
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: NO_STORE })
    return NextResponse.json({ ok: true, told: result.told.map((t) => ({ name: t.name, why: t.why })), combinedId: result.combinedId }, { headers: NO_STORE })
  } catch (error) {
    console.error("POST /api/combine failed:", error)
    return NextResponse.json({ error: "Could not record the decision", detail: errToDetail(error) }, { status: 500, headers: NO_STORE })
  }
}
