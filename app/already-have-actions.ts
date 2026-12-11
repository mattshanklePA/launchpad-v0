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
import { findAlreadyHave, OPEN_STATUSES } from "@/lib/alreadyHave"
import { MAX_DRAFT_TEXT, toAlreadyHaveView, type AlreadyHaveView } from "@/lib/reuseCheck"
import { getTenant } from "@/lib/tenant"

export async function checkAlreadyHave(draftText: string): Promise<AlreadyHaveView[]> {
  const session = await requireActionSession()
  if (typeof draftText !== "string") throw new Error("Refused: the draft text must be text")
  if (draftText.length > MAX_DRAFT_TEXT) throw new Error(`Refused: the draft is over ${MAX_DRAFT_TEXT} characters`)

  const tenant = getTenant()
  if (!tenant.features.alreadyHave) return []

  const { rows } = await fetchAllSubmissionRows(getSupabaseAdmin())
  const all = rows.map(submissionFromRow)
  const approved = all.filter((s) => getStatus(s) === "approved")
  // FIX-11: ideas still being worked are matched too, but only the ones this
  // person may already see (their own, or their office's for a reviewer).
  const open = visibleToSession(all.filter((s) => OPEN_STATUSES.includes(getStatus(s))), session)
  const matches = findAlreadyHave({ formData: { useCaseDescription: draftText } }, tenant, approved, open)
  return matches.map((m) => {
    const idea = m.kind === "idea" ? [...approved, ...open].find((s) => s.id === m.id) : undefined
    return toAlreadyHaveView(m, !!idea && visibleToSession([idea], session).length > 0)
  })
}
