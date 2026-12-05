// IB-1: the next step on a cleared (approved) idea. Pure, no I/O.
//
// Read only where `features.investmentBoard` is on (ES2). The value lives at
// `formData.nextStep` and is written ONLY by /api/next-step; the generic
// /api/submissions write path puts the stored value back (lib/serverAccess.ts).
//
// An approved idea with no `nextStep` is "to decide". Any idea that is not
// approved has no track at all (null).

import type { TenantConfig } from "@/lib/tenant"
import { optionLabel, humanizeOptionValue } from "@/lib/optionLabel"
import type { Submission } from "@/lib/submissions"
import { getStatus } from "@/lib/reviewWorkflow"
import { getDecidedAt, displayDayNumber } from "@/lib/timeToDecision"
import { DISPLAY_TIME_ZONE, formatKeystoneDate } from "@/lib/dateFormat"
import type { TenantCopy } from "@/lib/tenant/types"

export type TrackId =
  | "to_decide" | "use_what_we_have" | "market_research" | "vendor_demos" | "build_in_house"
  | "buy" | "pilot" | "fielded" | "on_hold" | "stopped"

export type Phase = "decide" | "find" | "get" | "prove" | "parked"
/** `officeId`/`office`/`role` are optional: they only say who a person is in the Owner list (FIX-19). */
export type Person = { name: string; email: string; officeId?: string; office?: string; role?: string }

/** "Maria Santos · Consolidated ERP (C-ERP)", or "Name · Role" when the person has no office, else the bare name. */
export function ownerOptionLabel(p: Person): string {
  const who = p.office?.trim() || p.role?.trim()
  return who ? `${p.name} · ${who}` : p.name
}

/** A person for the Owner list, from a stored user: their own office (none for an admin without one) and role, both as labels. */
export function personFromUser(
  u: { name: string; email: string; role: string; jobRole?: string | null; businessUnit?: string | null },
  tenant: TenantConfig,
): Person {
  const officeId = u.businessUnit?.trim() || undefined
  const office = officeId ? tenant.unit.options.find((o) => o.value === officeId)?.label : undefined
  const role = u.jobRole ? optionLabel(tenant, u.jobRole, ["submitterRoles"]) : humanizeOptionValue(u.role)
  return { name: u.name, email: u.email, officeId, office, role }
}

/** Owner options with people from the idea's own office first, then by name. */
export function sortOwners(people: Person[], ideaOfficeId: string): Person[] {
  const mine = (p: Person) => (!!ideaOfficeId && p.officeId === ideaOfficeId ? 0 : 1)
  return [...people].sort((a, b) => mine(a) - mine(b) || a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
}
export type TrackStep = { key: string; label: string }
export type Track = { id: TrackId; label: string; help: string; phase: Phase; steps: TrackStep[] }

// Board order. Step keys are stored on the record, so do not rename them.
export const NEXT_STEP_TRACKS: Track[] = [
  { id: "to_decide", label: "To decide", phase: "decide", help: "Cleared, and waiting for someone to choose what happens next.", steps: [] },
  {
    id: "use_what_we_have", label: "Use what we have", phase: "find",
    help: "A tool we already have may meet this need.",
    steps: [
      { key: "fits", label: "Confirm the tool fits" },
      { key: "access", label: "Get access or seats" },
      { key: "handoff", label: "Hand to the owning office" },
    ],
  },
  {
    id: "market_research", label: "Market research", phase: "find",
    help: "Find out what the market already offers before spending money.",
    steps: [
      { key: "need", label: "Write the need in plain words" },
      { key: "look", label: "Look: request for information, sources sought, marketplaces" },
      { key: "summary", label: "Write the market research summary" },
    ],
  },
  {
    id: "vendor_demos", label: "Vendor demos", phase: "find",
    help: "See a few real products side by side.",
    steps: [
      { key: "pick", label: "Pick two to four" },
      { key: "request", label: "Request demos" },
      { key: "score", label: "Score each demo on the same questions" },
    ],
  },
  {
    id: "build_in_house", label: "Build in-house", phase: "get",
    help: "Our own team builds it.",
    steps: [
      { key: "team", label: "Name the team and the money" },
      { key: "tracker", label: "Set it up in the team's work tracker" },
      { key: "first_version", label: "Build to a first version" },
    ],
  },
  {
    id: "buy", label: "Buy", phase: "get",
    help: "Buy a product or service.",
    steps: [
      { key: "path", label: "Pick the buying path" },
      { key: "package", label: "Build the contract package" },
      { key: "award", label: "Award" },
    ],
  },
  {
    id: "pilot", label: "Pilot", phase: "prove",
    help: "Try it with a small group against clear measures.",
    steps: [
      { key: "measures", label: "Set success measures and an end date" },
      { key: "run", label: "Run it" },
      { key: "decide", label: "Decide: scale, change or stop" },
    ],
  },
  {
    id: "fielded", label: "Fielded", phase: "prove",
    help: "In use.",
    steps: [
      { key: "authorized", label: "Authorized to run" },
      { key: "inventory", label: "In the inventory as in use" },
      { key: "measures_reported", label: "Measures reported" },
    ],
  },
  { id: "on_hold", label: "On hold", phase: "parked", help: "Paused. Needs a reason and a date to look again.", steps: [] },
  { id: "stopped", label: "Stopped", phase: "parked", help: "Not going ahead. Needs a reason.", steps: [] },
]

const TRACK_BY_ID = new Map(NEXT_STEP_TRACKS.map((t) => [t.id, t]))
export const isTrackId = (v: unknown): v is TrackId => typeof v === "string" && TRACK_BY_ID.has(v as TrackId)
export const getTrack = (id: TrackId): Track => TRACK_BY_ID.get(id)!

/** A tenant may replace the one-line help per track (`TenantConfig.nextStepHelp`). */
export function helpFor(id: TrackId, overrides?: Partial<Record<TrackId, string>>): string {
  return overrides?.[id] || getTrack(id).help
}

export type NextStepHistoryEntry = {
  at: string
  by: Person
  /** The track before this change; null for the first entry on an idea. */
  from: TrackId | null
  to: TrackId
  reason: string
  note?: string
  /** FIX-20: set only by "Update a step", which does not move the idea: steps done, and the new milestone when it changed. */
  update?: {
    done: number; total: number; milestone?: string
    /** FIX-31: the milestone's due date (YYYY-MM-DD), and the labels of the steps ticked in this change. Older entries have neither. */
    milestoneDue?: string; stepsDone?: string[]
  }
}

/**
 * FIX-20, FIX-31: the line for a change that did not move the idea, or null for a move. It says what changed
 * ("Step done: ...", "Milestone set: ...") and never "X to X". Older entries that recorded only counts keep
 * the progress line; an entry with nothing recorded says the step was confirmed.
 */
export function historyLine(
  e: NextStepHistoryEntry,
  copy: Pick<TenantCopy, "nsHistoryUpdated" | "nsHistoryMilestoneSet" | "nsHistoryStepDone" | "nsHistoryMilestoneDated" | "nsHistoryConfirmed">,
): string | null {
  const track = getTrack(e.to).label
  if (!e.update) return e.from === e.to ? copy.nsHistoryConfirmed.replace("{track}", track) : null
  const parts: string[] = []
  if (e.update.stepsDone?.length) parts.push(copy.nsHistoryStepDone.replace("{step}", e.update.stepsDone.join(", ")))
  if (e.update.milestone && e.update.milestoneDue) {
    parts.push(copy.nsHistoryMilestoneDated.replace("{milestone}", e.update.milestone).replace("{date}", formatKeystoneDate(`${e.update.milestoneDue}T12:00:00.000Z`).replace(/ \d{4}$/, "")))
  }
  if (parts.length) return parts.join("; ")
  const line = copy.nsHistoryUpdated
    .replace("{track}", track)
    .replace("{done}", String(e.update.done))
    .replace("{total}", String(e.update.total))
  return e.update.milestone ? `${line}, ${copy.nsHistoryMilestoneSet.replace("{milestone}", e.update.milestone)}` : line
}

export type NextStep = {
  track: TrackId
  owner: Person | null
  milestone: { text: string; due: string } | null // due is YYYY-MM-DD
  revisitOn: string | null // on hold only
  reason: string
  stepsDone: string[] // step keys
  blocked: { reason: string; at: string } | null
  /** null until someone decides; a suggestion alone does not decide. */
  decidedBy: Person | null
  decidedAt: string | null
  updatedAt: string
  suggested: { track: TrackId; by: Person; at: string } | null
  history: NextStepHistoryEntry[]
}

export function readNextStep(s: Submission): NextStep | null {
  const v = (s.formData as Record<string, unknown> | undefined)?.nextStep
  return v && typeof v === "object" ? (v as NextStep) : null
}

/** An approved idea with no next step is to_decide. Null for any idea that is not approved. */
export function trackOf(s: Submission): TrackId | null {
  if (getStatus(s) !== "approved") return null
  return readNextStep(s)?.track ?? "to_decide"
}

/** Steps ticked out of the track's steps; null when the track has no steps. Keys not in the track are ignored. */
export function stepProgress(s: Submission): { done: number; total: number } | null {
  const t = trackOf(s)
  if (t === null) return null
  const steps = getTrack(t).steps
  if (steps.length === 0) return null
  const ticked = readNextStep(s)?.stepsDone ?? []
  return { done: steps.filter((st) => ticked.includes(st.key)).length, total: steps.length }
}

// ---- health ----------------------------------------------------------------
// Rule, in order (first match wins):
//   not approved                          -> null
//   to_decide                             -> needs_call
//   on_hold, stopped                      -> parked   (nothing is due; never "at risk")
//   fielded                               -> done     (it is in use; no clock runs)
//   blocked set                           -> blocked
//   milestone due before today (New York)
//     or updatedAt more than 30 days ago  -> at_risk
//   track has steps and all are done      -> done
//   else                                  -> on_track
export type Health = "needs_call" | "blocked" | "at_risk" | "done" | "on_track" | "parked"
export const STALE_DAYS = 30

/** Today's date (YYYY-MM-DD) in the display zone. */
export function todayInDisplayZone(now: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: DISPLAY_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now))
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
  return `${g("year")}-${g("month")}-${g("day")}`
}

export function health(s: Submission, now: string): Health | null {
  const t = trackOf(s)
  if (t === null) return null
  if (t === "to_decide") return "needs_call"
  if (t === "on_hold" || t === "stopped") return "parked"
  if (t === "fielded") return "done"
  const n = readNextStep(s)!
  if (n.blocked) return "blocked"
  if (n.milestone?.due && n.milestone.due < todayInDisplayZone(now)) return "at_risk"
  const updated = Date.parse(n.updatedAt)
  if (Number.isFinite(updated) && Date.parse(now) - updated > STALE_DAYS * 86_400_000) return "at_risk"
  const steps = getTrack(t).steps
  if (steps.length > 0 && steps.every((st) => n.stepsDone?.includes(st.key))) return "done"
  return "on_track"
}

// ---- board -----------------------------------------------------------------
export type BoardColumn = { track: Track; ideas: Submission[]; count: number }

export function boardColumns(ideas: Submission[], _now: string): BoardColumn[] {
  const cols = NEXT_STEP_TRACKS.map((track) => ({ track, ideas: [] as Submission[], count: 0 }))
  for (const s of ideas) {
    const t = trackOf(s)
    const col = t && cols.find((c) => c.track.id === t)
    if (col) { col.ideas.push(s); col.count++ }
  }
  return cols
}

export type BoardCounts = {
  waiting: number
  atRiskOrBlocked: number
  /** Whole New York days from cleared to the first track chosen; lower middle for an even count; null when none. */
  medianDaysToFirstTrack: number | null
  fielded: number
}

/** FIX-16: the move to Fielded (last history entry that moved to it, else the decided time) falls in this calendar year (display zone). */
export function fieldedInYear(s: Submission, year: string): boolean {
  const n = readNextStep(s)
  if (!n) return false
  const move = [...(n.history ?? [])].reverse().find((e) => e.to === "fielded" && e.from !== "fielded")
  const at = move?.at ?? n.decidedAt
  return !!at && !Number.isNaN(Date.parse(at)) && todayInDisplayZone(at).slice(0, 4) === year
}

export function boardCounts(ideas: Submission[], now: string): BoardCounts {
  let waiting = 0, risky = 0, fielded = 0
  const year = todayInDisplayZone(now).slice(0, 4)
  const days: number[] = []
  for (const s of ideas) {
    const t = trackOf(s)
    if (t === null) continue
    const h = health(s, now)
    if (t === "to_decide") waiting++
    if (h === "at_risk" || h === "blocked") risky++
    if (t === "fielded" && fieldedInYear(s, year)) fielded++
    if (t !== "to_decide") {
      const n = readNextStep(s)!
      const first = n.history?.[0]?.at ?? n.decidedAt
      const cleared = getDecidedAt(s)
      if (first && cleared) {
        const d = displayDayNumber(first) - displayDayNumber(cleared)
        if (Number.isFinite(d) && d >= 0) days.push(d)
      }
    }
  }
  days.sort((a, b) => a - b)
  return { waiting, atRiskOrBlocked: risky, medianDaysToFirstTrack: days.length ? days[Math.ceil(days.length / 2) - 1] : null, fielded }
}

// ---- changes ---------------------------------------------------------------
export type NextStepChange =
  | { type: "set_track"; track: TrackId; owner?: Person | null; milestone?: { text: string; due: string } | null; reason?: string; revisitOn?: string | null }
  | { type: "update"; stepsDone?: string[]; milestone?: { text: string; due: string } | null; blocked?: { reason: string } | null; note?: string }
  | { type: "suggest"; track: TrackId }

export type ChangeResult = { ok: true; nextStep: NextStep } | { ok: false; status: 409 | 422; error: string }
const refuse = (status: 409 | 422, error: string): ChangeResult => ({ ok: false, status, error })

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !DATE_RE.test(v)) return false
  const d = new Date(`${v}T00:00:00.000Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")

function readOwner(v: unknown): Person | null | "bad" {
  if (v === undefined || v === null) return null
  const o = v as Record<string, unknown>
  if (typeof v !== "object" || !str(o.name) || !str(o.email)) return "bad"
  return { name: str(o.name), email: str(o.email) }
}
function readMilestone(v: unknown): { text: string; due: string } | null | "bad" {
  if (v === undefined || v === null) return null
  const o = v as Record<string, unknown>
  if (typeof v !== "object" || !str(o.text) || !isDate(o.due)) return "bad"
  return { text: str(o.text), due: o.due as string }
}

/** FIX-31: what an update changed: steps done now, the steps newly ticked (by label), and the milestone when it changed. */
function changeDetail(track: TrackId, before: NextStep, after: NextStep): NonNullable<NextStepHistoryEntry["update"]> {
  const steps = getTrack(track).steps
  const ticked = steps.filter((st) => after.stepsDone.includes(st.key) && !(before.stepsDone ?? []).includes(st.key)).map((st) => st.label)
  const m = after.milestone
  const milestoneChanged = !!m && (m.text !== before.milestone?.text || m.due !== before.milestone?.due)
  return {
    done: steps.filter((st) => after.stepsDone.includes(st.key)).length,
    total: steps.length,
    ...(milestoneChanged && m ? { milestone: m.text, milestoneDue: m.due } : {}),
    ...(ticked.length ? { stepsDone: ticked } : {}),
  }
}

/** Validate a change and return the new next step. Pure: `prev` is not modified. Who may ask is decided in lib/serverAccess.ts. */
export function applyNextStepChange(prev: NextStep | null, change: NextStepChange, actor: Person, now: string): ChangeResult {
  const c = change as Record<string, any>
  const track: TrackId = prev?.track ?? "to_decide"
  const base: NextStep = prev
    ? { ...prev, stepsDone: [...(prev.stepsDone ?? [])], history: [...(prev.history ?? [])] }
    : { track: "to_decide", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: null, decidedAt: null, updatedAt: now, suggested: null, history: [] }

  if (c?.type === "set_track") {
    if (!isTrackId(c.track)) return refuse(422, "Pick one of the listed next steps")
    if (c.track === "to_decide") return refuse(422, "Pick where it goes next")
    const owner = readOwner(c.owner)
    if (owner === "bad") return refuse(422, "An owner needs a name and an email")
    const milestone = readMilestone(c.milestone)
    if (milestone === "bad") return refuse(422, "A milestone needs words and a date (YYYY-MM-DD)")
    const reason = str(c.reason)
    if ((c.track === "on_hold" || c.track === "stopped") && !reason) return refuse(422, "Say why")
    let revisitOn: string | null = null
    if (c.track === "on_hold") {
      if (!isDate(c.revisitOn)) return refuse(422, "Pick a date to look at this again (YYYY-MM-DD)")
      revisitOn = c.revisitOn
    }
    const changed = c.track !== track
    const next: NextStep = {
      ...base, track: c.track, owner, milestone, reason, revisitOn,
      stepsDone: changed ? [] : base.stepsDone,
      blocked: changed ? null : base.blocked,
      decidedBy: actor, decidedAt: now, updatedAt: now, suggested: null,
    }
    next.history.push({
      at: now, by: actor, from: prev?.track ?? null, to: c.track, reason,
      // FIX-31: saving the same step again is not a move; record what changed instead.
      ...(changed || !prev ? {} : { update: changeDetail(c.track, base, next) }),
    })
    return { ok: true, nextStep: next }
  }

  if (c?.type === "update") {
    if (track === "to_decide") return refuse(409, "Pick a next step first")
    const next: NextStep = { ...base, updatedAt: now }
    if (c.stepsDone !== undefined) {
      const keys = new Set(getTrack(track).steps.map((s) => s.key))
      if (!Array.isArray(c.stepsDone) || c.stepsDone.some((k: unknown) => typeof k !== "string" || !keys.has(k))) return refuse(422, "That step is not part of this next step")
      next.stepsDone = [...new Set<string>(c.stepsDone)]
    }
    if (c.milestone !== undefined) {
      const m = readMilestone(c.milestone)
      if (m === "bad") return refuse(422, "A milestone needs words and a date (YYYY-MM-DD)")
      next.milestone = m
    }
    if (c.blocked !== undefined) {
      if (c.blocked === null) next.blocked = null
      else if (!str(c.blocked?.reason)) return refuse(422, "Say what is blocking it")
      else next.blocked = { reason: str(c.blocked.reason), at: now }
    }
    const note = str(c.note)
    const update = changeDetail(track, base, next)
    next.history.push({ at: now, by: actor, from: track, to: track, reason: "", update, ...(note ? { note } : {}) })
    return { ok: true, nextStep: next }
  }

  if (c?.type === "suggest") {
    if (track !== "to_decide") return refuse(409, "A next step is already chosen")
    if (!isTrackId(c.track) || c.track === "to_decide") return refuse(422, "Pick one of the listed next steps")
    const next: NextStep = { ...base, updatedAt: now, suggested: { track: c.track, by: actor, at: now } }
    // A suggestion is logged with from = the current track (null if none yet) and to = the suggested track.
    next.history.push({ at: now, by: actor, from: prev?.track ?? null, to: c.track, reason: "Suggested" })
    return { ok: true, nextStep: next }
  }

  return refuse(422, "Unknown change")
}
