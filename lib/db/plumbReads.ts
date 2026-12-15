// Database door for the `plumb_reads` table (db/migrations/0009_plumb_reads.sql).
// Each function holds exactly the query its caller ran before; callers keep
// their own error handling.

import { getSupabaseAdmin } from "@/lib/supabaseClient"

export async function getSavedRead(submissionId: string) {
  return await getSupabaseAdmin()
    .from("plumb_reads")
    .select("read, fingerprint, saved_at")
    .eq("submission_id", submissionId)
    .maybeSingle()
}

export async function upsertSavedRead(row: { submission_id: string; read: unknown; fingerprint: string; saved_at: string }) {
  return await getSupabaseAdmin()
    .from("plumb_reads")
    .upsert(row, { onConflict: "submission_id" })
}
