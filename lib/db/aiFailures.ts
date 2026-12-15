// Database door for the `ai_failures` table (db/migrations/0006_ai_failures.sql).

import { getSupabaseAdmin } from "@/lib/supabaseClient"

export async function logAiFailure(row: {
  tenant: string
  label: string
  outcome: string
  attempt: number
  model_id: string
  error_name: string | null
  error_message: string | null
  raw_text: string | null
}) {
  return await getSupabaseAdmin().from("ai_failures").insert(row)
}
