// Pure types + helpers for the KPI card grid, pulled out of kpi-card.tsx so
// they're unit-testable without rendering React (same split as
// lib/officeRollup.ts / components/admin/office-rollup.tsx).

import type { KpiDrilldown, KpiDrilldownItem, DuplicateClusterDrilldownItem } from "@/lib/dashboard/drilldown"
import type { GlossaryTermKey } from "@/lib/glossary"
import { STATUS_BORDER_L_CLASS, type KeystoneStatus } from "@/lib/statusTokens"
import { clusterHref } from "@/lib/rationalization"
import { getTenant } from "@/lib/tenant"
import { DEFAULT_COPY, tenantCopy } from "@/lib/tenant/copy"

export type KpiTrendDirection = "up" | "down" | "flat"
export type KpiStatus = "neutral" | "good" | "warning" | "critical"

export type KpiDelta = { value: string; direction: KpiTrendDirection }

export type KpiCardData = {
  id: string
  label: string
  value: string | number
  delta?: KpiDelta
  status?: KpiStatus
  /** Glossary key (lib/glossary.ts) behind the label's "?" tooltip — omitted for self-explanatory labels. */
  glossary?: GlossaryTermKey
  /** Short always-visible plain-language line under the value, for jargon labels a tooltip alone won't reach on touch. */
  subtitle?: string
}

/** Maps the KPI grid's own status vocabulary onto the DS's four-state healthy/attention/alert/neutral vocabulary (lib/statusTokens.ts), so cards render the exact same colors and StatusPill as the rest of the app. */
const STATUS_KEYSTONE: Record<KpiStatus, KeystoneStatus> = {
  neutral: "neutral",
  good: "healthy",
  warning: "attention",
  critical: "alert",
}

/** The DS status a KPI card's status maps to — feeds `<StatusPill>`. */
export function kpiStatusKeystone(status: KpiStatus = "neutral"): KeystoneStatus {
  return STATUS_KEYSTONE[status]
}

/** Left-border accent class for a KPI card's status. Status is carried by this accent + a StatusPill only — amber (or any status color) never fills the card as a background wash. */
export function kpiStatusAccentClass(status: KpiStatus = "neutral"): string {
  return STATUS_BORDER_L_CLASS[STATUS_KEYSTONE[status]]
}

/** Whether a KPI's status represents something that needs attention, for sort order and emphasis. */
export function kpiIsActionable(status: KpiStatus = "neutral"): boolean {
  return status === "warning" || status === "critical"
}

const STATUS_SORT_RANK: Record<KpiStatus, number> = { critical: 0, warning: 1, good: 2, neutral: 3 }

/** Sorts KPI cards so actionable/at-risk cards lead and neutral counts trail. Stable within a status. */
export function sortKpiCardsByPriority(cards: KpiCardData[]): KpiCardData[] {
  return [...cards].sort((a, b) => STATUS_SORT_RANK[a.status ?? "neutral"] - STATUS_SORT_RANK[b.status ?? "neutral"])
}

const TREND_TEXT_CLASS: Record<KpiTrendDirection, string> = {
  // emerald-600 on white is 3.76:1 at this text size (fails WCAG 2.1 AA
  // 4.5:1); emerald-700 clears it while staying visually "green".
  up: "text-emerald-700 dark:text-emerald-400",
  down: "text-red-600 dark:text-red-400",
  flat: "text-muted-foreground",
}

/** Text color class for a delta's trend direction. */
export function kpiTrendTextClass(direction: KpiTrendDirection): string {
  return TREND_TEXT_CLASS[direction]
}

/** One underlying item behind a KPI card — a plain submission or (for `duplicates`) a cluster. */
export type KpiDrilldownEntry = KpiDrilldownItem | DuplicateClusterDrilldownItem

/** How many baseball cards the hover preview shows before falling back to "+N more". */
export const KPI_HOVER_PREVIEW_LIMIT = 4

/**
 * True when a drill-down entry is a cross-bureau duplicate cluster rather
 * than a single submission — clusters carry `memberIds` (lib/dashboard/drilldown.ts),
 * plain items never do.
 */
export function isDuplicateClusterEntry(item: KpiDrilldownEntry): item is DuplicateClusterDrilldownItem {
  return "memberIds" in item
}

/** The `getKpiDrilldown` list for one KPI card id, `[]` if the card has no drill-down (or none loaded yet). */
export function kpiDrilldownEntriesFor(id: string, drilldown?: KpiDrilldown): KpiDrilldownEntry[] {
  if (!drilldown) return []
  return (drilldown as unknown as Record<string, KpiDrilldownEntry[]>)[id] ?? []
}

/** The first `limit` entries for the hover-card preview; the dialog always lists every entry. */
export function previewKpiDrilldownEntries(
  items: KpiDrilldownEntry[],
  limit: number = KPI_HOVER_PREVIEW_LIMIT,
): KpiDrilldownEntry[] {
  return items.slice(0, limit)
}

/** How many entries the hover-card preview truncates — 0 once every entry fits, driving the "+N more" affordance. */
export function kpiDrilldownOverflowCount(items: KpiDrilldownEntry[], limit: number = KPI_HOVER_PREVIEW_LIMIT): number {
  return Math.max(0, items.length - limit)
}

export type CardFieldPresentation = { badge: string | null; descriptor: string | null }

/** Above this word count, `cardField` reads as prose (e.g. high-impact rationale) rather than a short tag. */
const MAX_BADGE_WORDS = 3

/**
 * Splits a drill-down entry's free-form `cardField` (`lib/dashboard/drilldown.ts`)
 * into a short classification for a compact `Badge` and, when there's more to
 * say, a one-line descriptor — so a long repeated sentence never has to carry
 * both. `omb-reportable`'s `"<reason> (<Individual|Consolidated>)"` shape yields
 * both a badge and a descriptor; short categorical values (`"Ready"`, `"Decided"`,
 * `"Pending rationalization"`) become badge-only; long rationale text (`high-impact`)
 * stays a bare descriptor. A badge that would just repeat `item.stage` (pipeline's
 * `cardField` is literally its `STATUS_LABEL`, already shown next to it) is dropped
 * as redundant.
 */
export function presentCardField(item: KpiDrilldownEntry): CardFieldPresentation {
  const cardField = item.cardField.trim()
  const trailingParen = cardField.match(/^(.*\S)\s*\(([^()]+)\)$/)
  if (trailingParen) {
    return { badge: trailingParen[2], descriptor: trailingParen[1] }
  }
  if (cardField.length > 0 && cardField.split(/\s+/).length <= MAX_BADGE_WORDS) {
    return cardField.toLowerCase() === item.stage.trim().toLowerCase()
      ? { badge: null, descriptor: null }
      : { badge: cardField, descriptor: null }
  }
  return { badge: null, descriptor: cardField || null }
}

/** FIX-35: an overlap group whose decision is recorded (lib/dashboard/drilldown.ts marks it "Decided"). */
export function isDecidedGroup(item: KpiDrilldownEntry): boolean {
  return isDuplicateClusterEntry(item) && item.cardField.trim() === "Decided"
}

/**
 * FIX-14: the drill-down's heading. When every entry is an overlap group, count
 * groups, so a list of groups never reads as a list of use cases.
 */
export function drilldownHeading(items: KpiDrilldownEntry[], tenant: Parameters<typeof tenantCopy>[0] = getTenant()): string {
  const n = items.length
  if (n > 0 && items.every(isDuplicateClusterEntry)) {
    // FIX-35: once a group is decided, the heading counts only the groups still waiting.
    const decided = items.filter(isDecidedGroup).length
    if (decided > 0) {
      const waiting = n - decided
      return `${waiting} overlap group${waiting === 1 ? "" : "s"} waiting`
    }
    return `${n} overlap group${n === 1 ? "" : "s"}`
  }
  const copy = tenantCopy(tenant)
  return `${n} ${n === 1 ? copy.useCaseNoun : copy.useCaseNounPlural}`
}

/** FIX-14: "3 ideas in LOG-FIN / BTS" for an overlap group; null for a single idea. */
export function clusterEntrySummary(item: KpiDrilldownEntry): string | null {
  if (!isDuplicateClusterEntry(item)) return null
  const n = item.memberIds.length
  return `${n} idea${n === 1 ? "" : "s"} in ${item.bureauLabel}`
}

/**
 * Read-only detail route a drill-down entry's "Open" link should point at —
 * a duplicate cluster (RD-4) opens its own dedicated `/clusters/{id}` screen
 * (`item.id` is already the cluster's id, `toItem(lead, ...)` in
 * lib/dashboard/drilldown.ts), every other entry opens its submission detail.
 */
export function kpiDrilldownEntryHref(item: KpiDrilldownEntry): string {
  return isDuplicateClusterEntry(item) ? clusterHref(item.id) : `/submissions/${item.id}`
}

// Drill-down dialog footer hint (RD-1, mock 04) — one quiet line under the
// list explaining when the count will move, keyed by KpiCardData id (and the
// Action Center's own "duplicates"/"omb-review" ids, which open the same
// dialog — see action-center.tsx). `default` covers every id without one of
// its own.
const DRILLDOWN_FOOTER_HINT: Record<string, string> = {
  duplicates: "Either choice on the cluster page clears the block.",
  "omb-reportable": "Counts refresh as reviewers record assessments.",
  "omb-review": "Counts refresh as reviewers record assessments.",
  reportability: "Counts refresh as reviewers record assessments.",
  signoff: "Approved use cases appear here until their office confirms.",
}
const DEFAULT_DRILLDOWN_FOOTER_HINT = "Counts refresh as reviewers record decisions."

/** The drill-down dialog's footer hint for a metric id — `DEFAULT_DRILLDOWN_FOOTER_HINT` for any id without its own. */
export function drilldownFooterHint(id: string, tenant?: Parameters<typeof tenantCopy>[0]): string {
  // FIX-19: a tenant that sets its own overlap-group words (ES2) gets its own footer.
  if (id === "signoff" && tenant) {
    const noun = tenantCopy(tenant).useCaseNounPlural
    return `Approved ${noun} appear here until their office confirms.`
  }
  if (id === "duplicates" && tenant) {
    const own = tenantCopy(tenant).duplicatesFooterHint
    if (own) return own
  }
  return DRILLDOWN_FOOTER_HINT[id] ?? DEFAULT_DRILLDOWN_FOOTER_HINT
}

/**
 * ES2 "Where the portfolio stands" panels (NL-12, #313): the one line beside the
 * big number says what that number counts, so the two always agree. Existing
 * card fields only; `enterprise` is the enterprise-wide figure at office or
 * program scope.
 */
export function kpiMeaningLine(card: KpiCardData, enterprise?: string | number, tenant?: Parameters<typeof tenantCopy>[0]): string {
  const n = Number(card.value)
  const plural = n !== 1
  // FIX-20: each word comes from the tenant's copy; the defaults are the words this line always had.
  const copy = tenant ? tenantCopy(tenant) : DEFAULT_COPY
  let line: string
  switch (card.id) {
    case "pipeline":
      line = plural ? copy.kpiPipelineMany : copy.kpiPipelineOne
      break
    case "duplicates":
      line = `${plural ? "groups" : "group"} of ${copy.kpiDuplicatesNoun}${card.delta ? `, ${card.delta.value}` : ""}`
      break
    case "high-impact":
      line = plural ? copy.kpiHighImpactMany : copy.kpiHighImpactOne
      break
    case "rmf":
      line = plural ? copy.kpiRmfMany : copy.kpiRmfOne
      break
    case "time-to-decision":
      line = "from submission to decision, middle value"
      break
    default:
      line = [card.delta?.value].filter(Boolean).join(" ")
  }
  return enterprise !== undefined ? `${line} · of ${enterprise} enterprise-wide` : line
}
