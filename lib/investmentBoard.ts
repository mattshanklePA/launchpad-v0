// IB-5: pure helpers behind the Decision Center investment board. No I/O.
// Read only where `features.investmentBoard` is on (ES2). Grouping and counting
// themselves live in lib/nextSteps.ts (boardColumns, boardCounts); this file
// filters, groups by phase, and builds the Status view and its CSV.

import type { Submission } from "@/lib/submissions"
import { computeRiskProfile, type RiskLevel } from "@/lib/riskProfile"
import { getBusinessUnit, getStatus } from "@/lib/reviewWorkflow"
import { getDecidedAt } from "@/lib/timeToDecision"
import { csvLine } from "@/lib/csv"
import {
  boardColumns, health, readNextStep, trackOf,
  type BoardColumn, type Health, type Phase, type TrackId,
} from "@/lib/nextSteps"
import { dayInStep } from "@/lib/nextStepView"

export const NOT_GIVEN = "Not given"

export type BoardFilters = { office?: string; risk?: RiskLevel; health?: Health; track?: TrackId }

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
