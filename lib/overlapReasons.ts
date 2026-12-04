// MOCK-4 (ES2): the three plain lines under "Why these look like the same
// effort". Built from what each idea says about its problem, who uses it and
// its data. The similarity score is not read here. Pure, no wording: the
// screen supplies every label from the tenant copy.

import type { Submission } from "@/lib/submissions"
import type { TenantConfig } from "@/lib/tenant/types"
import { optionLabel } from "@/lib/optionLabel"
import { getBusinessUnit } from "@/lib/reviewWorkflow"
import { compareProfiles } from "@/lib/programProfiles"

export type OverlapReasonKey = "problem" | "users" | "data"

export type OverlapQuote = { office: string; text: string }

export type OverlapReason = {
  key: OverlapReasonKey
  /** One quote per idea that wrote something. A single quote when every idea says the same thing. */
  quotes: OverlapQuote[]
  /** Every idea that wrote something said the same thing (ignoring case and full stops). */
  same: boolean
}

const MAX_PHRASE = 80

/** The first sentence of a text, without its full stop, cut at a word when long. */
export function shortPhrase(text: string | undefined): string {
  const t = (text || "").trim().replace(/\s+/g, " ")
  if (!t) return ""
  const first = (t.match(/^.*?[.!?](\s|$)/)?.[0] ?? t).trim().replace(/[.!?]+$/, "")
  if (first.length <= MAX_PHRASE) return first
  const cut = first.slice(0, MAX_PHRASE)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).trimEnd()}…`
}

function shortOffice(label: string): string {
  return label.match(/\(([^()]+)\)\s*$/)?.[1] ?? label
}

function officeOf(s: Submission, tenant: TenantConfig): string {
  const unit = getBusinessUnit(s)
  const label = tenant.unit.options.find((o) => o.value === unit)?.label ?? (unit || "Unspecified")
  return shortOffice(label)
}

const norm = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

export function overlapReasons(members: Submission[], tenant: TenantConfig): OverlapReason[] {
  const read: Record<OverlapReasonKey, (s: Submission) => string> = {
    problem: (s) => s.formData.problemDefinition || s.formData.coreProblem || "",
    users: (s) =>
      s.formData.targetUserSummary ||
      s.formData.targetUserContext ||
      (s.formData.targetAudience ? optionLabel(tenant, s.formData.targetAudience, ["targetAudiences"]) : ""),
    // The idea's own data note; where it wrote none, the data its program profile says it would use.
    data: (s) => s.formData.trainingDataDescription?.trim() || compareProfiles([s], tenant).columns[0]?.profile?.mainData || "",
  }

  return (["problem", "users", "data"] as const).map((key) => {
    const all = members
      .map((m) => ({ office: officeOf(m, tenant), text: shortPhrase(read[key](m)) }))
      .filter((q) => q.text)
    const same = all.length > 0 && all.every((q) => norm(q.text) === norm(all[0].text))
    return { key, quotes: same ? [all[0]] : all, same }
  })
}
