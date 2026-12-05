// IB-5: pure helpers behind the Decision Center investment board. No I/O.
// Read only where `features.investmentBoard` is on (ES2). Grouping and counting
// themselves live in lib/nextSteps.ts (boardColumns, boardCounts); this file
// filters, groups by phase, and builds the Status view and its CSV.

import type { Submission } from "@/lib/submissions"
import { computeRiskProfile, type RiskLevel } from "@/lib/riskProfile"
import { getBusinessUnit, getStatus } from "@/lib/reviewWorkflow"
import { getDecidedAt, displayDayNumber } from "@/lib/timeToDecision"
import { csvLine } from "@/lib/csv"
import {
  boardColumns, boardCounts, fieldedInYear, getTrack, health, readNextStep, todayInDisplayZone, trackOf,
  type BoardColumn, type Health, type Phase, type TrackId,
} from "@/lib/nextSteps"
import { dayInStep } from "@/lib/nextStepView"
import { formatKeystoneDate } from "@/lib/dateFormat"

export const NOT_GIVEN = "Not given"

export type BoardGroup = "find" | "get"
export type BoardFilters = { office?: string; risk?: RiskLevel; health?: Health; track?: TrackId; group?: BoardGroup }

const GROUP_TRACKS: Record<BoardGroup, TrackId[]> = {
  find: ["use_what_we_have", "market_research", "vendor_demos"],
  get: ["build_in_house", "buy"],
}

export const PHASE_HEADINGS: { phase: Exclude<Phase, "parked">; heading: string }[] = [
  { phase: "decide", heading: "DECIDE" },
  { phase: "find", heading: "FIND" },
  { phase: "get", heading: "GET" },
  { phase: "prove", heading: "PROVE AND FIELD" },
]

export const riskOf = (s: Submission): RiskLevel => computeRiskProfile(s.formData).level

/** Only the ideas that match every filter that is set. Order is kept. */
export function filterBoard(ideas: Submission[], f: BoardFilters, now: string): Submission[] {
  return ideas.filter((s) => {
    if (f.office && getBusinessUnit(s) !== f.office) return false
    if (f.risk && riskOf(s) !== f.risk) return false
    if (f.health && health(s, now) !== f.health) return false
    if (f.track && trackOf(s) !== f.track) return false
    if (f.group && !GROUP_TRACKS[f.group].includes(trackOf(s) as TrackId)) return false
    return true
  })
}

export type PhaseGroup = { phase: Exclude<Phase, "parked">; heading: string; columns: BoardColumn[]; count: number }

/** The board's columns under their phase headings (catalog order), plus the On hold and Stopped strip. */
export function groupByPhase(ideas: Submission[], now: string): { phases: PhaseGroup[]; parked: BoardColumn[] } {
  const cols = boardColumns(ideas, now)
  return {
    phases: PHASE_HEADINGS.map(({ phase, heading }) => {
      const columns = cols.filter((c) => c.track.phase === phase)
      return { phase, heading, columns, count: columns.reduce((n, c) => n + c.count, 0) }
    }),
    parked: cols.filter((c) => c.track.phase === "parked"),
  }
}

/** Every track with its count, in board order. */
export const trackCounts = (ideas: Submission[]): BoardColumn[] => boardColumns(ideas, "")

// ---- needs your attention -----------------------------------------------------
export type Attention = { idea: Submission; kind: "blocked" | "at_risk" | "waiting"; why: string }
const MAX_WAITING = 3

export function needsAttention(ideas: Submission[], now: string): Attention[] {
  const out: Attention[] = []
  for (const s of ideas) {
    const h = health(s, now)
    const n = readNextStep(s)
    if (h === "blocked" && n?.blocked) out.push({ idea: s, kind: "blocked", why: n.blocked.reason })
    else if (h === "at_risk" && n) {
      out.push({
        idea: s, kind: "at_risk",
        why: n.milestone?.due && n.milestone.due < now.slice(0, 10) ? `${n.milestone.text} was due ${n.milestone.due}` : "No update in over 30 days",
      })
    }
  }
  const waiting = ideas
    .filter((s) => trackOf(s) === "to_decide")
    .sort((a, b) => (getDecidedAt(a) ?? "").localeCompare(getDecidedAt(b) ?? ""))
    .slice(0, MAX_WAITING)
  for (const s of waiting) {
    const d = dayInStep(s, now)
    out.push({ idea: s, kind: "waiting", why: d === null ? "Waiting for a call" : `Waiting ${d} ${d === 1 ? "day" : "days"} for a call` })
  }
  return out
}

// ---- by office ----------------------------------------------------------------
export type OfficeRow = {
  office: string
  toDecide: number; find: number; get: number; pilot: number; fielded: number; parked: number
  atRisk: number
  medianDaysInStep: number | null
}

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.ceil(s.length / 2) - 1]
}
const blank = (office: string): OfficeRow => ({ office, toDecide: 0, find: 0, get: 0, pilot: 0, fielded: 0, parked: 0, atRisk: 0, medianDaysInStep: null })

function tally(row: OfficeRow, s: Submission, now: string, days: number[]) {
  const t = trackOf(s)
  if (t === null) return
  const phase = t === "to_decide" ? "decide" : t === "on_hold" || t === "stopped" ? "parked" : t === "pilot" ? "pilot" : t === "fielded" ? "fielded" : null
  if (phase === "decide") row.toDecide++
  else if (phase === "parked") row.parked++
  else if (phase === "pilot") row.pilot++
  else if (phase === "fielded") row.fielded++
  else if (["use_what_we_have", "market_research", "vendor_demos"].includes(t)) row.find++
  else row.get++
  const h = health(s, now)
  if (h === "at_risk" || h === "blocked") row.atRisk++
  const d = dayInStep(s, now)
  if (d !== null) days.push(d)
}

export function officeRows(ideas: Submission[], now: string): OfficeRow[] {
  const rows = new Map<string, { row: OfficeRow; days: number[] }>()
  for (const s of ideas) {
    if (getStatus(s) !== "approved") continue
    const key = getBusinessUnit(s)
    const e = rows.get(key) ?? { row: blank(key), days: [] }
    rows.set(key, e)
    tally(e.row, s, now, e.days)
  }
  return [...rows.values()].map(({ row, days }) => ({ ...row, medianDaysInStep: median(days) })).sort((a, b) => a.office.localeCompare(b.office))
}

export function officeTotals(rows: OfficeRow[]): OfficeRow {
  const t = blank("Total")
  for (const r of rows) {
    t.toDecide += r.toDecide; t.find += r.find; t.get += r.get; t.pilot += r.pilot
    t.fielded += r.fielded; t.parked += r.parked; t.atRisk += r.atRisk
  }
  return t
}

export const OFFICE_CSV_HEADER = ["Office", "To decide", "Find", "Get", "Pilot", "Fielded", "At risk", "Median days in step"]

/** The by-office table as CSV: a header, one line per office, then a Total line. */
export function officeCsv(rows: OfficeRow[], label: (office: string) => string, totalMedian: number | null = null): string {
  const line = (name: string, r: OfficeRow, m: number | null) =>
    csvLine([name, r.toDecide, r.find, r.get, r.pilot, r.fielded, r.atRisk, m ?? ""].map(String))
  return [
    csvLine(OFFICE_CSV_HEADER),
    ...rows.map((r) => line(label(r.office), r, r.medianDaysInStep)),
    line("Total", officeTotals(rows), totalMedian),
  ].join("\n")
}

/** Median days in step across every idea, for the Total line. */
export function medianDaysInStep(ideas: Submission[], now: string): number | null {
  return median(ideas.map((s) => dayInStep(s, now)).filter((d): d is number => d !== null))
}

// ---- compare -----------------------------------------------------------------
/** The idea's own cost field, else "Not given". There is no cost field on the form today, so this reads `estimatedCost` if a record carries one. */
export function estimatedCost(s: Submission): string {
  const v = (s.formData as unknown as Record<string, unknown>)?.estimatedCost
  return typeof v === "string" && v.trim() ? v.trim() : NOT_GIVEN
}

// ---- IB-6: ways in --------------------------------------------------------------
export type ClearedByNextStep = { toDecide: number; find: number; get: number; pilot: number; fielded: number; atRiskOrBlocked: number }

/** The five counts the portfolio report shows, plus "at risk or blocked" (the same number as boardCounts). */
export function clearedByNextStep(ideas: Submission[], now: string): ClearedByNextStep {
  const t = officeTotals(officeRows(ideas, now))
  return { toDecide: t.toDecide, find: t.find, get: t.get, pilot: t.pilot, fielded: t.fielded, atRiskOrBlocked: boardCounts(ideas, now).atRiskOrBlocked }
}

/** Cleared ideas with no next step: how many, and how long the oldest has waited (whole days; null when none or unknown). */
export function waitingSummary(ideas: Submission[], now: string): { count: number; oldestDays: number | null } {
  const waiting = ideas.filter((s) => trackOf(s) === "to_decide")
  const days = waiting.map((s) => dayInStep(s, now)).filter((d): d is number => d !== null)
  return { count: waiting.length, oldestDays: days.length ? Math.max(...days) : null }
}

/** True for an idea that was combined into a different lead idea. Only the lead shows on the board. */
export function isCombinedAway(s: Submission): boolean {
  const r = (s.formData as unknown as Record<string, any>)?.rationalization
  return !!r && r.decision === "consolidated" && typeof r.leadSubmissionId === "string" && r.leadSubmissionId !== "" && r.leadSubmissionId !== s.id
}
export const boardIdeas = (ideas: Submission[]): Submission[] => ideas.filter((s) => !isCombinedAway(s))

export type BoardLink = "to_decide" | "find" | "get" | "pilot" | "fielded"
export const BOARD_HREF_TO_DECIDE = "/decisions?track=to_decide"
export function boardHrefFor(key: BoardLink): string {
  return key === "find" || key === "get" ? `/decisions?group=${key}` : `/decisions?track=${key}`
}

/** The filter a /decisions query string asks for. Anything unknown is ignored. */
export function boardFiltersFromQuery(q: { get(k: string): string | null }): BoardFilters {
  const track = q.get("track"), group = q.get("group")
  const f: BoardFilters = {}
  if (track && NEXT_STEP_TRACK_IDS.has(track)) f.track = track as TrackId
  else if (group === "find" || group === "get") f.group = group
  return f
}
const NEXT_STEP_TRACK_IDS = new Set<string>(["to_decide", "use_what_we_have", "market_research", "vendor_demos", "build_in_house", "buy", "pilot", "fielded", "on_hold", "stopped"])

export type MyWorkWords = { msWaiting: string; msLine: string; msLineNoMilestone: string; msNoOwner: string }

/** One read-only line for the submitter on a cleared idea. Null when the idea is not cleared. */
export function myWorkLine(s: Submission, w: MyWorkWords): string | null {
  const track = trackOf(s)
  if (track === null) return null
  if (track === "to_decide") return w.msWaiting
  const n = readNextStep(s)
  const owner = n?.owner?.name || w.msNoOwner
  const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "")
  if (!n?.milestone) return fill(w.msLineNoMilestone, { track: getTrack(track).label, owner })
  return fill(w.msLine, { track: getTrack(track).label, owner, milestone: n.milestone.text, date: formatKeystoneDate(`${n.milestone.due}T12:00:00.000Z`) })
}

// ---- MOCK-1: second lines on the tiles, and the Status band ----------------------
export type BoardTileNotes = { oldestWaitingDays: number | null; withNextStep: number; medianDaysToFielded: number | null }

/** The second line under each tile: oldest wait, ideas with a next step, and the median days from cleared to fielded (fielded this year). */
export function boardTileNotes(ideas: Submission[], now: string): BoardTileNotes {
  const year = todayInDisplayZone(now).slice(0, 4)
  let withNextStep = 0
  const toField: number[] = []
  for (const s of ideas) {
    const t = trackOf(s)
    if (t === null) continue
    if (t !== "to_decide" && t !== "on_hold" && t !== "stopped") withNextStep++
    if (t === "fielded" && fieldedInYear(s, year)) {
      const n = readNextStep(s)
      const move = [...(n?.history ?? [])].reverse().find((e) => e.to === "fielded" && e.from !== "fielded")
      const at = move?.at ?? n?.decidedAt
      const cleared = getDecidedAt(s)
      if (at && cleared) {
        const d = displayDayNumber(at) - displayDayNumber(cleared)
        if (Number.isFinite(d) && d >= 0) toField.push(d)
      }
    }
  }
  return { oldestWaitingDays: waitingSummary(ideas, now).oldestDays, withNextStep, medianDaysToFielded: median(toField) }
}

export type StatusSummary = { cleared: number; withOwner: number; attention: number }

/** The Status band line: cleared ideas, those on an active track with an owner, and those that need attention. */
export function statusSummary(ideas: Submission[], now: string): StatusSummary {
  let cleared = 0, withOwner = 0
  for (const s of ideas) {
    const t = trackOf(s)
    if (t === null) continue
    cleared++
    if (t !== "to_decide" && t !== "on_hold" && t !== "stopped" && readNextStep(s)?.owner) withOwner++
  }
  return { cleared, withOwner, attention: needsAttention(ideas, now).length }
}

/** The Monday of the week that holds `now` (display zone), as "7 Dec". */
export function weekOfLabel(now: string): string {
  const [y, m, d] = todayInDisplayZone(now).split("-").map(Number)
  const day = new Date(Date.UTC(y, m - 1, d))
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(day)
}

/** "28 Nov": a milestone's date without the year, as the board card shows it. */
/** The day an idea was cleared, as "20 Nov" (display zone); null when it has no clearing date. */
export function clearedDay(s: Submission): string | null {
  const at = getDecidedAt(s)
  return at ? formatKeystoneDate(at).replace(/ \d{4}$/, "") : null
}

export const shortDate = (ymd: string): string => formatKeystoneDate(`${ymd}T12:00:00.000Z`).replace(/ \d{4}$/, "")
