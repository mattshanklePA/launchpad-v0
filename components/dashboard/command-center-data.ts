// Pure assembly logic for the Command Center dashboard layout (RD-1) — the
// shared body components/dashboard/command-center.tsx renders for both the
// Department (CC-4) and Bureau/Office (CC-7) dashboards. Split out so it's
// unit-testable without rendering React, same pattern as
// department-dashboard-data.ts. Nothing here changes a count or a predicate:
// every number is read from `buildActionItems`/`buildKpiCards`/`getKpiDrilldown`
// (department-dashboard-data.ts, lib/dashboard/*) — this module only decides
// how to word and group what those already computed.

import type { TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import type { DuplicateClusterDrilldownItem } from "@/lib/dashboard/drilldown"
import type { Submission } from "@/lib/submissions"
import { getStatus, statusLabel, businessUnitLabel, officeLabel, type SubmissionStatus } from "@/lib/reviewWorkflow"
import { clusterHref } from "@/lib/rationalization"
import { DISPLAY_TIME_ZONE, formatKeystoneDate } from "@/lib/dateFormat"
import { kpiDrilldownEntryHref } from "./kpi-card-data"
import type { ActionItem } from "./action-center-data"
import type { KeystoneStatus } from "@/lib/statusTokens"

const SPELLED_COUNT: Record<number, string> = {
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
}

/** Spells out 2-9 for prose ("Three program offices are building…"); falls back to the digit outside that range. */
export function spellCount(n: number): string {
  return SPELLED_COUNT[n] ?? String(n)
}

/** Splits an ActionItem/DashboardAction-style title's leading digit run from its sentence, so the row can bold just the count. `["", title]` when the title has no leading number. */
export function splitLeadingCount(title: string): [count: string, rest: string] {
  const m = title.match(/^(\d+)\s+(.*)$/)
  return m ? [m[1], m[2]] : ["", title]
}

/** The number a row's Count cell shows: the title's first number wherever it sits ("Check if it goes in the AI inventory: 10 submissions" -> "10"), or "–" if there is none. */
export function countFromTitle(title: string): string {
  return title.match(/\d+/)?.[0] ?? "–"
}

export { formatKeystoneDate } from "@/lib/dateFormat"

/** Splits a `"Name (CODE)"` option label (bureau/office labels throughout `lib/tenant`) into its code and bare name; `code: null` when the label carries no trailing parenthetical. */
export function splitLabelCode(label: string): { code: string | null; name: string } {
  const m = label.match(/^(.*\S)\s*\(([^()]+)\)\s*$/)
  return m ? { code: m[2], name: m[1] } : { code: null, name: label }
}

/** Truncates a use-case title to `max` characters with an ellipsis — reviewer detail's breadcrumb and header eyebrow (issue #206) use it in place of an ES-#### id, since submissions have no such id (see `docs/design/handoff/DIVERGENCES.md`). */
export function truncateTitle(title: string, max = 40): string {
  return title.length > max ? `${title.slice(0, max - 1).trimEnd()}…` : title
}

/** A business-unit code's short label ("AT&R") for a chrome-width slot — same parenthetical-abbreviation extraction as dashboard-shell.tsx's `sessionBusinessUnitShortLabel`, keyed off a raw unit code (e.g. a submission's business unit, or a bureau sign-off's `bureau`) instead of a session. */
export function shortBusinessUnitLabel(unit: string): string {
  const label = businessUnitLabel(unit)
  return splitLabelCode(label).code ?? label
}

/**
 * The reviewer-header eyebrow's per-record identifier — every submission id
 * in this codebase (seed and live) is `{prefix}-{unit}-{rest...}` (e.g.
 * `es2-acws-source-selection-scoring`, `sub-<ts>-<rand>`); this drops the
 * first two hyphen-separated segments (the tenant/seed prefix and the unit
 * code — already shown elsewhere on the card) and uppercases what's left, so
 * two records in the same unit never print the same string. A plain
 * `id.slice(0, N)` doesn't have that property: it's a shared prefix for
 * every record in the unit, not a per-record identifier. Falls back to the
 * full id, uppercased, for an id with fewer than three segments.
 */
export function uniqueSlugTail(id: string): string {
  const parts = id.split("-")
  const tail = parts.length > 2 ? parts.slice(2).join("-") : id
  return tail.toUpperCase()
}

/**
 * NL-13 (#314): the record band's eyebrow place name. The program's short name
 * ("ACWS") when the record sits in a program; for an office with no programs,
 * the office short name ("HR-FM"). Never the record's internal ID.
 */
export function recordPlaceShortLabel(unit: string, office: string): string {
  if (office) {
    const label = officeLabel(unit, office)
    return splitLabelCode(label).code ?? label
  }
  return shortBusinessUnitLabel(unit)
}

export type HeroCluster = {
  headline: string
  body: string
  officeLabels: string[]
  href: string
  hint: string
}

/**
 * The "Do this first" hero card's copy, built from the same
 * `getKpiDrilldown(...).duplicates` list the Duplicates KPI card and the
 * Action Center's "Rationalize" row already read — never a new count. `null`
 * when nothing is pending (no hero to show). The headline always describes
 * the first pending cluster; with more than one pending, the body names how
 * many are waiting instead of trying to summarize all of them at once.
 */
export function buildHeroCluster(
  pendingClusters: DuplicateClusterDrilldownItem[],
  tenant: TenantConfig,
): HeroCluster | null {
  if (pendingClusters.length === 0) return null
  const lead = pendingClusters[0]
  const officeLabels = lead.bureauLabel.split(" / ").filter(Boolean)
  const unitPluralLower = tenant.tierLabels.unitPlural.toLowerCase()
  const memberCount = lead.memberIds.length

  const copy = tenantCopy(tenant)
  const headline = `${spellCount(memberCount)} ${unitPluralLower} are building ${lead.title}.`
  const body =
    pendingClusters.length === 1
      ? `One duplicate cluster is ${copy.pendingDecisionPhrase}. Nothing in it can be approved until you consolidate it or mark it ${copy.keepSeparate}.`
      : `${pendingClusters.length} duplicate clusters are ${copy.pendingDecisionPhrase}. Nothing in them can be approved until each is consolidated or marked ${copy.keepSeparate}.`

  return {
    headline,
    body,
    officeLabels,
    href: kpiDrilldownEntryHref(lead),
    // Mock copy (docs/design/Home - Command Center.dc.html, 01 Dashboard -
    // Action Center.dc.html): the mock's fixed "three" made general for any
    // member count.
    hint: `Opens the ${spellCount(memberCount).toLowerCase()} ${copy.useCaseNounPlural} side by side. Nothing is merged until you choose.`,
  }
}

/** The first severity-"critical" item, if any — the one the hero card promotes and the rows below must not repeat. */
export function findHeroItem(items: ActionItem[]): ActionItem | null {
  return items.find((i) => i.severity === "critical") ?? null
}

/** The row list below the hero — every item except the one already promoted. */
export function rowItems(items: ActionItem[], hero: ActionItem | null): ActionItem[] {
  return hero ? items.filter((i) => i.id !== hero.id) : items
}

// Mirrors lib/reviewWorkflow.ts's `statusBadgeClasses` mapping (in_review ->
// attention, needs_info/rejected -> alert, approved -> healthy, submitted/draft
// -> neutral) as a KeystoneStatus enum rather than a class string, for
// StatusPill (which takes the enum, not a class).
const SUBMISSION_STATUS_KEYSTONE: Record<SubmissionStatus, KeystoneStatus> = {
  draft: "neutral",
  submitted: "neutral",
  in_review: "attention",
  needs_info: "alert",
  approved: "healthy",
  rejected: "alert",
  combined: "neutral",
}

export function submissionStatusKeystone(status: SubmissionStatus): KeystoneStatus {
  return SUBMISSION_STATUS_KEYSTONE[status]
}

export type ScopedSubmissionRow = {
  id: string
  title: string
  meta: string
  statusLabel: string
  statusKeystone: KeystoneStatus
  href: string
}

/**
 * One row of the scoped "Use cases in this {program|program office}" list
 * (mock 02) — the submitter/date meta line, or "in duplicate cluster" when
 * the submission is itself a pending-rationalization cluster member, per a
 * cluster set the caller already computed (e.g. `clusterDuplicates` +
 * `isRationalizationPending`, lib/rationalization.ts — the same building
 * blocks `lib/dashboard/metrics.ts` uses, just not re-deriving its summary).
 * A pending member's "Open" opens its dedicated cluster page (RD-4) instead
 * of its own submission — the cluster, not the submission, is what's
 * blocking it.
 */
export function scopedSubmissionRow(s: Submission, pendingClusterId: string | undefined, tenant?: Parameters<typeof statusLabel>[1]): ScopedSubmissionRow {
  const pendingClusterMember = !!pendingClusterId
  const submitterName = String((s.formData as Record<string, unknown>)?.submitterName || "").trim() || "Unknown submitter"
  const meta = pendingClusterMember
    ? `${submitterName} · in duplicate cluster`
    : `${submitterName} · submitted ${formatKeystoneDate(s.submittedAt)}`
  const status = getStatus(s)
  return {
    id: s.id,
    title: String((s.formData as Record<string, unknown>)?.useCaseTitle || "Untitled idea"),
    meta,
    statusLabel: pendingClusterMember ? "Blocked" : statusLabel(status, tenant),
    statusKeystone: pendingClusterMember ? "alert" : submissionStatusKeystone(status),
    href: pendingClusterId ? clusterHref(pendingClusterId) : `/submissions/${s.id}`,
  }
}
