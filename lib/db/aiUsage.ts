// Database door for the `ai_usage` table (db/migrations/0008_ai_usage.sql).

import { getSupabaseAdmin } from "@/lib/supabaseClient"

export async function logAiUsage(row: {
  tenant: string
  action: string
  submission_id: string | null
  tokens_in: number
  tokens_out: number
  duration_ms: number
  success: boolean
}) {
  return await getSupabaseAdmin().from("ai_usage").insert(row)
}

export async function listAiUsageSince(tenant: string, since: string) {
  return await getSupabaseAdmin()
    .from("ai_usage")
    .select("created_at, action, tokens_in, tokens_out, duration_ms, success")
    .eq("tenant", tenant)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50000)
}
