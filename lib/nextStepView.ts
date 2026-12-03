// IB-4: pure helpers behind the Next step panel on the idea record. No I/O.
// Read only where `features.investmentBoard` is on (ES2). The server still
// decides who may change what (lib/serverAccess.ts authorizeNextStep); these
// only choose which buttons to show.

import type { Submission } from "@/lib/submissions"
import { getDecidedAt, displayDayNumber } from "@/lib/timeToDecision"
import { readNextStep, trackOf, type TrackId } from "@/lib/nextSteps"

/** "Day N in this step": the day the step began is day 1 (New York days). Null when the idea is not approved or has no start. */
export function dayInStep(s: Submission, now: string): number | null {
  if (trackOf(s) === null) return null
  const n = readNextStep(s)
  const start = n?.decidedAt ?? getDecidedAt(s)
  if (!start) return null
  const d = displayDayNumber(now) - displayDayNumber(start) + 1
  return Number.isFinite(d) ? Math.max(1, d) : null
}

const NEXT_STAGE: Partial<Record<TrackId, TrackId>> = { build_in_house: "pilot", buy: "pilot", pilot: "fielded" }

export type TimelineEntry = { key: "submitted" | "cleared" | TrackId; state: "past" | "current" | "next" }

/** Submitted, Cleared, each track from history (suggestions and plain updates skipped), and the group's next stage greyed. */
export function timelineOf(s: Submission): TimelineEntry[] {
  const track = trackOf(s)
  if (track === null) return []
  const out: TimelineEntry[] = [{ key: "submitted", state: "past" }]
  const visited: TrackId[] = []
  for (const h of readNextStep(s)?.history ?? []) {
    if (h.reason === "Suggested" || h.from === h.to) continue
    if (visited[visited.length - 1] !== h.to) visited.push(h.to)
  }
  if (track !== "to_decide" && visited[visited.length - 1] !== track) visited.push(track)
  out.push({ key: "cleared", state: visited.length === 0 ? "current" : "past" })
  visited.forEach((k, i) => out.push({ key: k, state: i === visited.length - 1 ? "current" : "past" }))
  // The group's next stage only: Pilot after a Get track, Fielded after Pilot. Never a sibling in the same group.
  const next = NEXT_STAGE[track]
  if (next && !visited.includes(next)) out.push({ key: next, state: "next" })
  return out
}

export const canChoose = (role: string): boolean => role === "admin"

export function canUpdate(s: Submission, viewer: { role: string; email?: string }): boolean {
  const n = readNextStep(s)
  if (trackOf(s) === null || trackOf(s) === "to_decide") return false
  if (viewer.role === "admin") return true
  const owner = n?.owner?.email
  return !!owner && !!viewer.email && owner.toLowerCase() === viewer.email.toLowerCase()
}

export const canSuggest = (s: Submission, role: string): boolean => role === "reviewer" && trackOf(s) === "to_decide"

/** FIX-15: whether the "Cleared" line shows on the decided record, and whether it carries the board link (only people who may open /decisions). */
export function clearedLine(a: {
  investmentBoard: boolean | undefined; approved: boolean; track: TrackId | null; role: string
}): { show: boolean; link: boolean } {
  const reviewer = a.role === "reviewer" || a.role === "admin"
  const show = a.investmentBoard === true && a.approved && a.track === "to_decide" && reviewer
  return { show, link: show }
}
