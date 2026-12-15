// Database door for the `demo_state` table (db/migrations/0007_demo_reset_stamp.sql).

import { getSupabaseAdmin } from "@/lib/supabaseClient"

export async function getDemoResetStamp() {
  return await getSupabaseAdmin()
    .from("demo_state")
    .select("last_reset_at")
    .eq("id", 1)
    .maybeSingle()
}

export async function upsertDemoResetStamp(lastResetAt: string) {
  return await getSupabaseAdmin()
    .from("demo_state")
    .upsert({ id: 1, last_reset_at: lastResetAt }, { onConflict: "id" })
}
