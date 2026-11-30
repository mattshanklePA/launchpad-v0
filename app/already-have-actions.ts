"use server"

// F9-2a (#371): "Do we already have this?" on the server. Signed-in callers only
// (the person comes from the verified session). Ideas are loaded here, matched by
// lib/alreadyHave.ts, and each match is rebuilt as a NEW object with an allow-list
// of values (see toAlreadyHaveView), never a copied record. Approved ideas only.
// `inMyScope` is worked out here with `visibleToSession`, never taken from the
// browser. Off (or missing) `features.alreadyHave` returns an empty list. No AI call.

import { requireActionSession } from "@/lib/session/guard"
import { getSupabaseAdmin } from "@/lib/supabaseClient"
import { submissionFromRow } from "@/lib/submissionFromRow"
import { fetchAllSubmissionRows } from "@/lib/fetchAllSubmissionRows"
import { visibleToSession } from "@/lib/serverAccess"
import { getStatus } from "@/lib/reviewWorkflow"
import { findAlreadyHave } from "@/lib/alreadyHave"
import { MAX_DRAFT_TEXT, toAlreadyHaveView, type AlreadyHaveView } from "@/lib/reuseCheck"
import { getTenant } from "@/lib/tenant"

export async function checkAlreadyHave(draftText: string): Promise<AlreadyHaveView[]> {
  const session = requireActionSession()
  if (typeof draftText !== "string") throw new Error("Refused: the draft text must be text")
  if (draftText.length > MAX_DRAFT_TEXT) throw new Error(`Refused: the draft is over ${MAX_DRAFT_TEXT} characters`)

  const tenant = getTenant()
  if (!tenant.features.alreadyHave) return []

  const { rows } = await fetchAllSubmissionRows(getSupabaseAdmin())
  const approved = rows.map(submissionFromRow).filter((s) => getStatus(s) === "approved")
  const matches = findAlreadyHave({ formData: { useCaseDescription: draftText } }, tenant, approved)
  return matches.map((m) => {
    const idea = m.kind === "idea" ? approved.find((s) => s.id === m.id) : undefined
    return toAlreadyHaveView(m, !!idea && visibleToSession([idea], session).length > 0)
  })
}
