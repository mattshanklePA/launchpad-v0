// "Do we already have this?" (F9-1, #370): a pure check of a draft idea against
// the tools a tenant already runs and the ideas already approved. No AI call,
// no screen: nothing reads this yet (F9-2b turns it on).
//
// Words come from `tokenize` in lib/similarity.ts, used as it is.
//   - Tool: how many of its match words are in the draft; at least two.
//   - Approved idea: shared words over all words (Jaccard) at or above the cut-off.
// Best first = most shared words; ties keep tools before ideas, then id order.

import { tokenize } from "@/lib/similarity"
import { getStatus, getBusinessUnit, STATUS_LABEL } from "@/lib/reviewWorkflow"
import { getDecidedAt } from "@/lib/timeToDecision"
import { DISPLAY_TIME_ZONE } from "@/lib/dateFormat"
import type { Submission } from "@/lib/submissions"
import type { TenantConfig } from "@/lib/tenant/types"

export type AlreadyHaveMatch = {
  kind: "tool" | "idea"
  id: string
  title: string
  officeLabel: string
  statusLine: string
  whatItDoes?: string  // tools only
}

export type AlreadyHaveDraft = { id?: string; formData: Record<string, unknown> }

const TEXT_FIELDS = [
  "useCaseTitle",
  "useCaseDescription",
  "coreProblem",
  "proposedSolution",
  "problemDefinition",
  "solutionSummary",
] as const

export const ALREADY_HAVE_MAX = 3
export const MIN_DRAFT_WORDS = 8
export const MIN_TOOL_WORDS = 2
// Set against the ES2 sample ideas: a restated idea scores well above this,
// unrelated ideas stay well below it (see lib/alreadyHave.test.ts).
export const IDEA_CUTOFF = 0.2
/** FIX-11: statuses of an idea still being worked, matched only when the caller may see it. */
export const OPEN_STATUSES = ["submitted", "in_review", "needs_info"] as const as readonly string[]

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export function gatherText(formData: Record<string, unknown>): string {
  return TEXT_FIELDS.map((f) => formData?.[f])
    .filter((v): v is string => typeof v === "string")
    .join(" ")
}

function sinceLabel(since: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(since)
  const name = m ? MONTHS_LONG[Number(m[2]) - 1] : undefined
  return name ? `In use since ${name} ${m![1]}` : "In use"
}

function approvedLabel(iso: string | undefined): string {
  if (!iso) return "Approved"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "Approved"
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DISPLAY_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(d)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return `Approved ${get("day")} ${MONTHS[get("month") - 1]} ${get("year")}`
}

type Scored = { match: AlreadyHaveMatch; shared: number }

export function findAlreadyHave(
  draft: AlreadyHaveDraft,
  tenant: TenantConfig,
  approvedIdeas: Submission[],
  /**
   * FIX-11: ideas still being worked (sent, in review, needs info) that the
   * caller may already see. The caller filters these by who-sees-what; this
   * function never widens what anyone sees. Empty by default.
   */
  openIdeas: Submission[] = [],
): AlreadyHaveMatch[] {
  const draftWords = new Set(tokenize(gatherText(draft.formData)))
  if (draftWords.size < MIN_DRAFT_WORDS) return []

  const officeLabel = (value: string) => tenant.unit.options.find((o) => o.value === value)?.label ?? ""
  const scored: Array<Scored & { order: number }> = []

  for (const tool of tenant.toolsInUse ?? []) {
    const words = new Set(tool.matchWords.flatMap((w) => tokenize(w)))
    let shared = 0
    for (const w of words) if (draftWords.has(w)) shared++
    if (shared < MIN_TOOL_WORDS) continue
    scored.push({
      order: 0,
      shared,
      match: {
        kind: "tool",
        id: tool.id,
        title: tool.name,
        officeLabel: officeLabel(tool.office),
        statusLine: sinceLabel(tool.since),
        whatItDoes: tool.whatItDoes,
      },
    })
  }

  const candidates: Array<[Submission, boolean]> = [
    ...approvedIdeas.map((s): [Submission, boolean] => [s, true]),
    ...openIdeas.map((s): [Submission, boolean] => [s, false]),
  ]
  for (const [s, approved] of candidates) {
    if (s.id === draft.id) continue
    if (approved ? getStatus(s) !== "approved" : !OPEN_STATUSES.includes(getStatus(s))) continue
    const words = new Set(tokenize(gatherText(s.formData as Record<string, unknown>)))
    if (words.size === 0) continue
    let shared = 0
    for (const w of words) if (draftWords.has(w)) shared++
    const ratio = shared / (draftWords.size + words.size - shared)
    if (ratio < IDEA_CUTOFF) continue
    const title = (s.formData as Record<string, unknown>).useCaseTitle
    scored.push({
      order: 1,
      shared,
      match: {
        kind: "idea",
        id: s.id,
        title: typeof title === "string" ? title : "",
        officeLabel: officeLabel(getBusinessUnit(s)),
        statusLine: approved ? approvedLabel(getDecidedAt(s)) : STATUS_LABEL[getStatus(s)],
      },
    })
  }

  return scored
    .sort((a, b) => b.shared - a.shared || a.order - b.order || (a.match.id < b.match.id ? -1 : a.match.id > b.match.id ? 1 : 0))
    .slice(0, ALREADY_HAVE_MAX)
    .map((x) => x.match)
}
