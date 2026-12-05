// Executive portfolio report numbers (F5-1, #318). Pure functions, no screen
// code: the screen, the PDF and the office table all read this one result, so
// they cannot disagree. Nothing calls it yet.
//
// Every rule is reused, never re-derived: status, office and labels from
// lib/reviewWorkflow.ts, risk from lib/riskProfile.ts, duplicate groups from
// lib/rationalization.ts, decision time and median from lib/timeToDecision.ts.
// Days are whole calendar days in the fixed America/New_York zone
// (lib/dateFormat.ts), so the answer never depends on the viewer's time zone.
//
// Choices the issue left open:
//  - "open" idea = not yet approved or rejected.
//  - "still in review" (rule b) = status in_review.
//  - A high-risk idea that is already inside a waiting duplicate group is
//    listed once, as the group, not twice.
//  - Group days waiting = days since the group's earliest idea was submitted.
//    Group title = overlapGroupName (lib/rationalization.ts): the lead idea's
//    title once a decision sets one, else the earliest idea's title. Holder = an assigned reviewer on
//    an open member, else the program office of the earliest open member.
//  - With `officeId`, duplicate groups are found across the whole portfolio
//    (a group needs two offices), then kept when one of its ideas belongs to
//    that office. Ideas covered counts that office's ideas only; offices
//    involved still names every office in the group.
//  - Share of the portfolio is each row's ideas over the ideas in the set being
//    reported (so 100% for a single office).

import type { Submission } from "@/lib/submissions"
import { withoutCombinedMembers } from "@/lib/combine"
import { getStatus, getBusinessUnit, getOffice, getAssigneeName, STATUS_LABEL, statusLabel, type SubmissionStatus } from "@/lib/reviewWorkflow"
import { clearedByNextStep, boardIdeas, type ClearedByNextStep } from "@/lib/investmentBoard"
import { computeRiskProfile, type RiskLevel } from "@/lib/riskProfile"
import { determineHighImpact } from "@/lib/highImpactDetermination"
import { clusterDuplicates, isRationalizationPending, getRationalization, clusterHref, overlapGroupName, type RationalizationCluster } from "@/lib/rationalization"
import { getBureauSignoff } from "@/lib/bureauSignoff"
import { formatKeystoneDate } from "@/lib/dateFormat"
import { displayDayNumber, formatDays, medianTimeToDecision, timeToDecision, decidedDays } from "@/lib/timeToDecision"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig } from "@/lib/tenant"
import type { FocusArea } from "@/lib/tenant/types"

const MAX_LEADER_ITEMS = 3

export type RiskWord = string

export type PortfolioIdea = {
  id: string
  title: string
  office: string
  program: string
  status: string
  risk: RiskWord
  riskLevel: RiskLevel
  reason: string
  /** "N days open" or "N days to decide". */
  days: string
  /** Number behind `days`, used for ordering; undefined for a decision with no time on file. */
  daysValue: number | undefined
  decidedBy: string
  /** Approved or rejected. */
  decided: boolean
  /** The stored status, for exports (the label above may read Cleared on ES2). */
  statusKey: SubmissionStatus
  /** Sits in a group of look-alike ideas from more than one office. */
  inOverlap: boolean
  priority: { labels: string[]; text: string }
  href: string
  /** MOCK-5: "2 Oct 2026". */
  submitted: string
  /** MOCK-5: what the idea's own record says, for the detail grid. Empty string when not written. */
  detail: { what: string; who: string; measure: string }
}

export type OverlapGroupRow = {
  id: string
  title: string
  offices: string[]
  ideas: number
  /** Still waiting on a combine or keep-separate decision. */
  waiting: boolean
  /** FIX-38: how a decided group was decided; undefined while it waits. */
  outcome: "consolidated" | "keep_separate" | undefined
  /** Every idea id in the group (FIX-27: the idea table groups under it). */
  memberIds: string[]
  /** The stage of the group's first idea, as the My work list shows it. */
  stage: string
  href: string
}

export type LeaderItem = {
  kind: "overlap" | "high_risk"
  id: string
  title: string
  why: string
  daysWaiting: number
  heldBy: string
  heldByKind: "reviewer" | "office"
  href: string
}

export type OfficeRow = {
  id: string
  label: string
  ideas: number
  highRisk: number
  inReview: number
  decided: number
  medianDays: number | undefined
  share: number
}

export type PortfolioReport = {
  tenantId: string
  officeId: string | undefined
  /** The office this report is limited to, undefined for the whole portfolio. */
  scopeLabel: string | undefined
  period: { start: string | undefined; end: string; label: string }
  summary: {
    risk: { high: number; medium: number; low: number; unassessed: number; total: number; topReason: { text: string; count: number } | undefined }
    decisions: { decided: number; approved: number; notApproved: number; medianDays: number | undefined; medianCovers: number }
    overlap: {
      groups: number
      ideas: number
      offices: number
      largest: { title: string; offices: string[] } | undefined
      /** FIX-38 (ES2 panel): only groups still waiting a decision. */
      open: {
        groups: number
        ideas: number
        offices: number
        largest: { title: string; offices: string[] } | undefined
        list: OverlapGroupRow[]
        keptSeparate: number
        combined: number
      }
      /** FIX-14: every group, largest first, each with its own page. */
      list: OverlapGroupRow[]
    }
    dataCheck: {
      withOfficeAndRisk: number
      noMeasure: number
      noMeasureIds: string[]
      officesWithNoIdeas: number
      officesWithNoIdeasLabels: string[]
      noPriority: number
    }
  }
  needsLeader: { items: LeaderItem[]; openCount: number }
  offices: { rows: OfficeRow[]; totals: Omit<OfficeRow, "id" | "label"> }
  ideas: PortfolioIdea[]
  /** IB-6: set only where the investment board is on (ES2). Not in the PDF. */
  clearedByNextStep?: ClearedByNextStep
}

type Copy = ReturnType<typeof tenantCopy>

/**
 * FIX-19: the sentence after "of N ideas are high risk." A reason is "most
 * common" only when it repeats; when the top reason occurs once, every
 * high-risk idea has its own and the line says so. Undefined when no idea is high risk.
 */
export function riskTopReasonLine(
  copy: Pick<Copy, "reportRiskTopReason" | "reportRiskNoTopReason">,
  risk: { high: number; topReason: { text: string; count: number } | undefined },
): string | undefined {
  if (!risk.topReason) return undefined
  if (risk.topReason.count <= 1) return copy.reportRiskNoTopReason
  return copy.reportRiskTopReason
    .replace("{reason}", risk.topReason.text)
    .replace("{count}", String(risk.topReason.count))
    .replace("{high}", String(risk.high))
}

const isDecided = (s: Submission) => {
  const st = getStatus(s)
  return st === "approved" || st === "rejected"
}

const title = (s: Submission) => String((s.formData as unknown as Record<string, unknown>)?.useCaseTitle || "").trim() || s.id

const text = (s: Submission, key: string) => {
  const v = (s.formData as unknown as Record<string, unknown>)?.[key]
  return typeof v === "string" ? v.trim() : ""
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []
}

/** Removes every parenthetical (nested too), e.g. a citation, and tidies the gap it leaves. */
function stripCitations(text: string): string {
  let out = text
  let prev: string
  do {
    prev = out
    out = out.replace(/\s*\([^()]*\)/g, "")
  } while (out !== prev)
  return out.replace(/\s+([.,;:])/g, "$1").replace(/\s{2,}/g, " ").trim()
}

function daysBetween(fromIso: string, toMs: number): number {
  const d = displayDayNumber(new Date(toMs).toISOString()) - displayDayNumber(fromIso)
  return Number.isFinite(d) ? Math.max(0, d) : 0
}

function joinList(items: string[], and: string): string {
  if (items.length <= 1) return items.join("")
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`
}

function riskWord(level: RiskLevel, copy: Copy): string {
  switch (level) {
    case "high":
      return copy.portfolioRiskHigh
    case "medium":
      return copy.portfolioRiskMedium
    case "low":
      return copy.portfolioRiskLow
    default:
      return copy.portfolioRiskUnassessed
  }
}

/** FIX-19: the level word and one-sentence reason the report shows for one idea, so a decided record shows the same. */
export function riskForIdea(s: Submission, tenant: TenantConfig): { level: RiskLevel; word: string; reason: string } {
  const copy = tenantCopy(tenant)
  const level = computeRiskProfile(s.formData).level
  return { level, word: riskWord(level, copy), reason: plainReason(s, level, tenant, copy) }
}

/**
 * FIX-19: the "Risk" fact in a decided record's decision box, ES2 only
 * (`features.cockpitLook`): the report's own level word and one-sentence reason
 * for the idea. Null on every other site, whose box stays as it was.
 */
export function decidedRiskFact(
  s: Submission,
  tenant: TenantConfig,
): { label: string; value: string; reason: string; tone: "alert" | "attention" | "healthy" | "neutral" } | null {
  if (!tenant.features.cockpitLook) return null
  const r = riskForIdea(s, tenant)
  const tone = r.level === "high" ? "alert" : r.level === "medium" ? "attention" : r.level === "low" ? "healthy" : "neutral"
  return { label: tenantCopy(tenant).decisionFactRisk, value: r.word, reason: r.reason, tone }
}

function standardReason(level: RiskLevel, copy: Copy): string {
  switch (level) {
    case "high":
      return copy.portfolioReasonHigh
    case "medium":
      return copy.portfolioReasonMedium
    case "low":
      return copy.portfolioReasonLow
    default:
      return copy.portfolioReasonUnassessed
  }
}

const RISK_RANK: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2, unknown: 3 }

/** The one-line plain reason: the record's own, else the first high-impact reason without its citation, else the standard line. */
function plainReason(s: Submission, level: RiskLevel, tenant: TenantConfig, copy: Copy): string {
  const own = (s.formData as unknown as Record<string, unknown>)?.riskPlainReason
  if (typeof own === "string" && own.trim()) return own.trim()
  const impact = determineHighImpact(s.formData, tenant)
  if (impact.recommendation === "yes" && impact.reasons[0]) {
    const cleaned = stripCitations(impact.reasons[0])
    if (cleaned) return cleaned
  }
  return standardReason(level, copy)
}

export function buildPortfolioReport(
  submissions: Submission[],
  tenant: TenantConfig,
  now: number,
  officeId?: string,
): PortfolioReport {
  const copy = tenantCopy(tenant)
  const allOffices = tenant.unit.options
  const officeValues = new Set(allOffices.map((o) => o.value))
  const officeName = (unit: string) => allOffices.find((o) => o.value === unit)?.label ?? (unit || copy.portfolioNoOffice)
  const programName = (unit: string, program: string) =>
    program ? (allOffices.find((o) => o.value === unit)?.offices?.find((p) => p.value === program)?.label ?? program) : ""

  // Groups are found over everything, then scoped (a group needs two offices).
  const clusters = clusterDuplicates(submissions, tenant)
  // FIX-28: an idea combined into another is counted once, inside the combined idea (the CSV and PDF read this report).
  const counted = withoutCombinedMembers(submissions)
  const set = officeId ? counted.filter((s) => getBusinessUnit(s) === officeId) : counted
  const inSet = new Set(set.map((s) => s.id))
  const byId = new Map(submissions.map((s) => [s.id, s]))

  const levelOf = new Map(set.map((s) => [s.id, computeRiskProfile(s.formData).level]))
  const level = (s: Submission) => levelOf.get(s.id) ?? "unknown"
  const open = set.filter((s) => !isDecided(s))
  const inAnyGroup = new Set(clusters.flatMap((c) => c.memberIds))

  // Priorities the tenant knows about: enterprise and every program office's own.
  const focusById = new Map<string, FocusArea>()
  for (const f of [...tenant.focusAreas, ...allOffices.flatMap((o) => o.focusAreas ?? [])]) focusById.set(f.id, f)
  const focusLabels = (s: Submission) => {
    const seen = new Set<string>()
    for (const id of strList(s.formData.usptoFocusArea)) if (focusById.has(id)) seen.add(focusById.get(id)!.label)
    return [...seen]
  }

  // ── Every idea ──
  const ideas: PortfolioIdea[] = set.map((s) => {
    const lv = level(s)
    const decided = isDecided(s)
    const daysValue = decided ? timeToDecision(s) : daysBetween(s.submittedAt, now)
    const days =
      daysValue === undefined
        ? copy.portfolioNotRecorded
        : (decided ? copy.portfolioDaysToDecide : copy.portfolioDaysOpen).replace("{days}", formatDays(daysValue))
    const labels = focusLabels(s)
    const unit = getBusinessUnit(s)
    return {
      id: s.id,
      title: title(s),
      office: officeName(unit),
      program: programName(unit, getOffice(s)),
      status: getStatus(s) === "rejected" && copy.portfolioStatusRejected ? copy.portfolioStatusRejected : statusLabel(getStatus(s), tenant),
      statusKey: getStatus(s),
      risk: riskWord(lv, copy),
      riskLevel: lv,
      reason: plainReason(s, lv, tenant, copy),
      days,
      daysValue,
      decided,
      inOverlap: inAnyGroup.has(s.id),
      decidedBy: decided ? getBureauSignoff(s)?.signedOffByName || copy.portfolioNotRecorded : copy.portfolioNotYet,
      priority: { labels, text: labels.length ? labels.join(", ") : copy.portfolioNoPriority },
      href: `/submissions/${s.id}`,
      submitted: formatKeystoneDate(s.submittedAt),
      detail: {
        what: text(s, "useCaseDescription") || text(s, "solutionSummary"),
        who: text(s, "targetUserSummary"),
        measure: text(s, "successMetrics"),
      },
    }
  })
  ideas.sort(
    (a, b) => RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel] || (b.daysValue ?? -1) - (a.daysValue ?? -1) || a.id.localeCompare(b.id),
  )

  // ── Summary: risk ──
  const high = set.filter((s) => level(s) === "high")
  const reasonCounts = new Map<string, number>()
  for (const s of high) {
    const text = ideas.find((i) => i.id === s.id)!.reason
    reasonCounts.set(text, (reasonCounts.get(text) ?? 0) + 1)
  }
  const topReason = [...reasonCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const risk = {
    high: high.length,
    medium: set.filter((s) => level(s) === "medium").length,
    low: set.filter((s) => level(s) === "low").length,
    unassessed: set.filter((s) => level(s) === "unknown").length,
    total: set.length,
    topReason: topReason ? { text: topReason[0], count: topReason[1] } : undefined,
  }

  // ── Summary: decisions ──
  const decidedSet = set.filter(isDecided)
  const decisions = {
    decided: decidedSet.length,
    approved: decidedSet.filter((s) => getStatus(s) === "approved").length,
    notApproved: decidedSet.filter((s) => getStatus(s) === "rejected").length,
    medianDays: medianTimeToDecision(set),
    medianCovers: decidedDays(set).length,
  }

  // ── Summary: overlap ──
  // FIX-39: an idea combined into another leaves `set`, but its group was still decided for that office, so the
  // office still touches it. A group touches the scope through any member in it, combined or not.
  const touched = new Set((officeId ? submissions.filter((s) => getBusinessUnit(s) === officeId) : submissions).map((s) => s.id))
  const groups = clusters.filter((c) => c.memberIds.some((id) => inSet.has(id) || touched.has(id)))
  // FIX-39: a viewer limited to one office is handed only that office's ideas, so a group with other offices in it
  // cannot form for them. Its decision is on their own idea, so the group is still known as decided, from that alone.
  const formed = new Set(clusters.map((c) => c.id))
  const decidedOnly = new Map<string, Submission[]>()
  if (officeId) {
    for (const s of submissions) {
      if (!touched.has(s.id)) continue
      const r = getRationalization(s)
      if (!r?.clusterId || formed.has(r.clusterId) || (r.decision !== "keep_separate" && r.decision !== "consolidated")) continue
      decidedOnly.set(r.clusterId, [...(decidedOnly.get(r.clusterId) ?? []), s])
    }
  }
  const earliest = (ids: string[]) =>
    ids
      .map((id) => byId.get(id)!)
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id))
  const groupOffices = (c: RationalizationCluster) => [...new Set(earliest(c.memberIds).map(getBusinessUnit))]
  const byLargest = [...groups].sort(
    (a, b) => b.memberIds.length - a.memberIds.length || b.maxSimilarity - a.maxSimilarity || a.id.localeCompare(b.id),
  )
  const largestGroup = byLargest[0]
  const decidedOnlyList = [...decidedOnly.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([id, found]) => {
      const members = earliest(found.map((m) => m.id))
      return {
        id,
        title: overlapGroupName(members, id),
        offices: [...new Set(members.map(getBusinessUnit))].map(officeName),
        ideas: members.length,
        memberIds: members.map((m) => m.id),
        stage: statusLabel(getStatus(members[0])),
        waiting: false,
        outcome: getRationalization(members[0])?.decision,
        href: clusterHref(id),
      }
    })
  const overlap = {
    list: [...byLargest.map((c) => {
      const members = earliest(c.memberIds)
      return {
        id: c.id,
        title: overlapGroupName(members, c.id),
        offices: groupOffices(c).map(officeName),
        ideas: c.memberIds.length,
        memberIds: members.map((m) => m.id),
        stage: statusLabel(getStatus(byId.get(c.memberIds[0])!)),
        waiting: members.some((m) => !isDecided(m) && isRationalizationPending(m, [c])),
        outcome: members.some((m) => isRationalizationPending(m, [c]))
          ? undefined
          : members.map(getRationalization).find((r) => r && r.clusterId === c.id)?.decision,
        href: clusterHref(c.id),
      }
    }), ...decidedOnlyList],
    groups: groups.length + decidedOnlyList.length,
    ideas: new Set(groups.flatMap((c) => c.memberIds.filter((id) => inSet.has(id)))).size,
    offices: new Set(groups.flatMap(groupOffices)).size,
    largest: largestGroup
      ? { title: overlapGroupName(earliest(largestGroup.memberIds), largestGroup.id), offices: groupOffices(largestGroup).map(officeName) }
      : undefined,
  }

  const openGroups = groups.filter((c) => overlap.list.find((g) => g.id === c.id)?.waiting)
  const openList = overlap.list.filter((g) => g.waiting)
  const openLargest = openList[0] // list is already largest first
  const openSummary = {
    groups: openGroups.length,
    ideas: new Set(openGroups.flatMap((c) => c.memberIds.filter((id) => inSet.has(id)))).size,
    offices: new Set(openGroups.flatMap(groupOffices)).size,
    largest: openLargest ? { title: openLargest.title, offices: openLargest.offices } : undefined,
    list: openList,
    keptSeparate: overlap.list.filter((g) => !g.waiting && g.outcome === "keep_separate").length,
    combined: overlap.list.filter((g) => !g.waiting && g.outcome === "consolidated").length,
  }

  // ── Summary: data check ──
  const noMeasure = set.filter((s) => !String(s.formData.successMetrics || "").trim() && strList(s.formData.keyMetrics).length === 0)
  const reportOffices = officeId ? allOffices.filter((o) => o.value === officeId) : allOffices
  const emptyOffices = reportOffices.filter((o) => !set.some((s) => getBusinessUnit(s) === o.value))
  const dataCheck = {
    withOfficeAndRisk: set.filter((s) => officeValues.has(getBusinessUnit(s)) && level(s) !== "unknown").length,
    noMeasure: noMeasure.length,
    noMeasureIds: noMeasure.map((s) => s.id),
    officesWithNoIdeas: emptyOffices.length,
    officesWithNoIdeasLabels: emptyOffices.map((o) => o.label),
    noPriority: set.filter((s) => focusLabels(s).length === 0).length,
  }

  // ── Needs a leader's decision ──
  const items: LeaderItem[] = []
  const inWaitingGroup = new Set<string>()
  for (const c of groups) {
    const openMembers = earliest(c.memberIds).filter((m) => !isDecided(m) && isRationalizationPending(m, [c]))
    if (openMembers.length === 0) continue
    for (const m of openMembers) inWaitingGroup.add(m.id)
    const all = earliest(c.memberIds)
    const reviewer = openMembers.map(getAssigneeName).find(Boolean)
    items.push({
      kind: "overlap",
      id: c.id,
      title: overlapGroupName(all, c.id),
      why: copy.portfolioWaitOverlap.replace("{offices}", joinList(groupOffices(c).map(officeName), copy.portfolioListAnd)),
      daysWaiting: daysBetween(all[0].submittedAt, now),
      heldBy: reviewer || officeName(getBusinessUnit(openMembers[0])),
      heldByKind: reviewer ? "reviewer" : "office",
      href: clusterHref(c.id),
    })
  }
  for (const s of set) {
    if (level(s) !== "high" || getStatus(s) !== "in_review" || inWaitingGroup.has(s.id)) continue
    const reviewer = getAssigneeName(s)
    items.push({
      kind: "high_risk",
      id: s.id,
      title: title(s),
      why: copy.portfolioWaitHighRisk.replace("{reason}", ideas.find((i) => i.id === s.id)!.reason),
      daysWaiting: daysBetween(s.submittedAt, now),
      heldBy: reviewer || officeName(getBusinessUnit(s)),
      heldByKind: reviewer ? "reviewer" : "office",
      href: `/submissions/${s.id}`,
    })
  }
  items.sort((a, b) => b.daysWaiting - a.daysWaiting || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))

  // ── By program office ──
  const row = (id: string, label: string, rows: Submission[]): OfficeRow => ({
    id,
    label,
    ideas: rows.length,
    highRisk: rows.filter((s) => level(s) === "high").length,
    inReview: rows.filter((s) => getStatus(s) === "in_review").length,
    decided: rows.filter(isDecided).length,
    medianDays: medianTimeToDecision(rows),
    share: set.length ? rows.length / set.length : 0,
  })
  const rows = reportOffices.map((o) => row(o.value, o.label, set.filter((s) => getBusinessUnit(s) === o.value)))
  const stray = set.filter((s) => !reportOffices.some((o) => o.value === getBusinessUnit(s)))
  if (stray.length > 0) rows.push(row("", copy.portfolioNoOffice, stray))
  const totals = row("", "", set)

  // ── Period ──
  const earliestSubmitted = set.map((s) => s.submittedAt).filter((v) => !Number.isNaN(new Date(v).getTime())).sort()[0]
  const end = new Date(now).toISOString()
  const period = {
    start: earliestSubmitted,
    end,
    label: earliestSubmitted ? `${formatKeystoneDate(earliestSubmitted)} to ${formatKeystoneDate(end)}` : formatKeystoneDate(end),
  }

  const { id: _id, label: _label, ...totalsOnly } = totals
  return {
    tenantId: tenant.id,
    officeId,
    scopeLabel: officeId ? officeName(officeId) : undefined,
    period,
    summary: { risk, decisions, overlap: { ...overlap, open: openSummary }, dataCheck },
    needsLeader: { items: items.slice(0, MAX_LEADER_ITEMS), openCount: open.length },
    offices: { rows, totals: totalsOnly },
    ideas,
    ...(tenant.features.investmentBoard === true ? { clearedByNextStep: clearedByNextStep(boardIdeas(set), end) } : {}),
  }
}

/** FIX-25: "Logistics & Finance (LOG-FIN)" -> "LOG-FIN". A label with no bracketed code stays whole. */
export function officeShortCode(label: string): string {
  return /\(([^()]+)\)\s*$/.exec(label)?.[1] ?? label
}
