// F9-2a (#371): the "Do we already have this?" rules, pure and server-side.
//   - `buildReuseCheck`: turns what the browser sent (choice, text, ids) into the
//     stored `reuseCheck`. Titles come from the server's own lookup, the time
//     from `now`. Nothing the browser says about a title or a time is kept.
//   - `toAlreadyHaveView`: the allow-list. A NEW object with four values plus a
//     plain yes/no; a record is never copied and trimmed.

import { hasEnoughWords } from "@/lib/reviewerDecision"
import type { AlreadyHaveMatch } from "@/lib/alreadyHave"
import type { Submission } from "@/lib/submissions"
import type { ToolInUse } from "@/lib/tenant/types"

export const REUSE_CHOICES = ["use_that", "mine_different", "not_sure"] as const
export type ReuseChoice = (typeof REUSE_CHOICES)[number]

export type ReuseCheck = {
  choice: ReuseChoice
  matches: Array<{ id: string; title: string }>
  differenceText?: string
  at: string
}

export const MAX_DRAFT_TEXT = 5000

export type ReuseBuild = { ok: true; value: ReuseCheck } | { ok: false; error: string }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {})

export function buildReuseCheck(args: {
  sent: unknown
  toolsInUse: ToolInUse[]
  approvedIdeas: Submission[]
  now: string
  isApproved: (s: Submission) => boolean
}): ReuseBuild {
  const sent = obj(args.sent)
  const choice = sent.choice
  if (typeof choice !== "string" || !(REUSE_CHOICES as readonly string[]).includes(choice)) {
    return { ok: false, error: "Choose one of the three answers" }
  }
  const ids = Array.isArray(sent.ids) ? sent.ids : []
  const matches: ReuseCheck["matches"] = []
  for (const id of ids) {
    if (typeof id !== "string") return { ok: false, error: "That match is not a tool or an approved idea" }
    const tool = args.toolsInUse.find((t) => t.id === id)
    if (tool) { matches.push({ id, title: tool.name }); continue }
    const idea = args.approvedIdeas.find((s) => s.id === id && args.isApproved(s))
    if (!idea) return { ok: false, error: "That match is not a tool or an approved idea" }
    const title = obj(idea.formData).useCaseTitle
    matches.push({ id, title: typeof title === "string" ? title : "" })
  }
  const text = typeof sent.differenceText === "string" ? sent.differenceText.trim() : ""
  if (choice === "mine_different" && !hasEnoughWords(text) ) {
    return { ok: false, error: "Say in a few words how yours is different" }
  }
  return {
    ok: true,
    value: { choice: choice as ReuseChoice, matches, ...(text ? { differenceText: text } : {}), at: args.now },
  }
}

// FIX-10 (3b): does a `reuseCheck` in the sent shape (choice, ids, text) mean the
// same as the stored one (choice, matches, text, time)? Same choice, same ids in
// the same order as the stored matches, same trimmed difference text.
export function sentMeansStored(sent: unknown, stored: unknown): boolean {
  const s = obj(sent)
  const t = obj(stored)
  if (typeof s.choice !== "string" || s.choice !== t.choice) return false
  if (!Array.isArray(s.ids) || !Array.isArray(t.matches)) return false
  const storedIds = (t.matches as unknown[]).map((m) => obj(m).id)
  if (s.ids.length !== storedIds.length || s.ids.some((id, i) => id !== storedIds[i])) return false
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "")
  return text(s.differenceText) === text(t.differenceText)
}

export type AlreadyHaveView = {
  id: string
  title: string
  officeLabel: string
  statusLine: string
  /** Plain yes/no: is this idea inside the caller's own scope. Nothing else. */
  inMyScope: boolean
}

export function toAlreadyHaveView(m: AlreadyHaveMatch, inMyScope: boolean): AlreadyHaveView {
  return { id: m.id, title: m.title, officeLabel: m.officeLabel, statusLine: m.statusLine, inMyScope: inMyScope === true }
}
