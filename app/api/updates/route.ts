// /api/updates (FIX-28, ES2): the signed-in person's own Updates (My work).
//   GET   → their updates, newest first (new ones have no readAt)
//   PATCH → body { id }: mark one of their own as read (an update clears when opened)
// A site where the `updates` table does not exist yet answers an empty list.

import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabaseClient"
import { requireSession } from "@/lib/session/guard"
import type { AppUpdate } from "@/lib/updates"

export const dynamic = "force-dynamic"
const NO_STORE = { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate" } as const

export async function GET(req: Request) {
  const guard = requireSession(req)
  if (!guard.ok) return guard.response
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("updates")
      .select("*")
      .ilike("email", guard.session.email)
      .order("created_at", { ascending: false })
      .limit(50)
    if (error) {
      console.warn("[updates] read skipped:", error.message)
      return NextResponse.json({ updates: [] }, { headers: NO_STORE })
    }
    const updates: AppUpdate[] = (data || []).map((r: any) => ({
      id: r.id, email: r.email, kind: r.kind, title: r.title, body: r.body, why: r.why, link: r.link,
      linkLabel: r.link_label, submissionId: r.submission_id ?? undefined, createdAt: r.created_at, readAt: r.read_at,
    }))
    return NextResponse.json({ updates }, { headers: NO_STORE })
  } catch (error) {
    console.warn("[updates] read skipped:", error instanceof Error ? error.message : error)
    return NextResponse.json({ updates: [] }, { headers: NO_STORE })
  }
}

export async function PATCH(req: Request) {
  const guard = requireSession(req)
  if (!guard.ok) return guard.response
  try {
    const { id } = (await req.json()) as { id?: string }
    if (!id || typeof id !== "string") return NextResponse.json({ error: "Missing id" }, { status: 400 })
    const { error } = await getSupabaseAdmin()
      .from("updates")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .ilike("email", guard.session.email)
    if (error) throw error
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  } catch (error) {
    console.error("PATCH /api/updates failed:", error)
    return NextResponse.json({ error: "Could not mark the update read" }, { status: 500, headers: NO_STORE })
  }
}
