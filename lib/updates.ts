// FIX-28 (ES2): the words of an Update (Updates.dc.html) and the channel message.
// Pure. Written once here so the in-app block and the channel say the same thing.

import type { Told } from "@/lib/combine"
import { shortOffice } from "@/lib/combine"

export type UpdateKind = "combined" | "kept_separate" | "undone_combine" | "undone_separate"

export type AppUpdate = {
  id: string
  email: string
  kind: UpdateKind
  title: string
  body: string
  why: string
  link: string
  linkLabel: string
  submissionId?: string
  createdAt: string
  readAt?: string | null
}

export type NewUpdate = Omit<AppUpdate, "id" | "createdAt" | "readAt">

type Ctx = {
  decision: "consolidated" | "keep_separate"
  undone?: boolean
  decidedBy: string
  decidedAt: string
  reason: string
  /** Title of the told person's own idea in the group. */
  ideaTitle: string
  combinedId?: string
  /** The id of the idea that leads the combined idea. */
  leadId?: string
  combinedTitle?: string
  leadOfficeId?: string
  ownerName?: string
  memberCount: number
  officeIds: string[]
  leadIdeaOfficeId?: string
  otherTitles?: string[]
}

const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", day: "numeric", month: "short" }).format(new Date(iso))

/** "Avery Lang, 4 Dec: "reason"". */
export function whyLine(c: Pick<Ctx, "decidedBy" | "decidedAt" | "reason">): string {
  return `${c.decidedBy}, ${dayLabel(c.decidedAt)}: "${c.reason.trim()}"`
}

export function buildUpdate(person: Told, c: Ctx): NewUpdate {
  const lead = c.leadOfficeId ? shortOffice(c.leadOfficeId) : ""
  const idea = `"${c.ideaTitle}"`
  const base = { email: person.email, submissionId: person.submissionId, why: whyLine(c) }
  const combinedHref = c.combinedId ? `/submissions/${c.combinedId}` : ""
  const ownHref = person.submissionId ? `/submissions/${person.submissionId}` : ""

  if (c.undone) {
    if (c.decision === "consolidated") {
      return { ...base, kind: "undone_combine", title: "The combine was undone", link: ownHref, linkLabel: "Open the idea",
        body: `${idea} is back where it stood. The combined idea "${c.combinedTitle ?? ""}" was removed.` }
    }
    return { ...base, kind: "undone_separate", title: "The overlap decision was undone", link: ownHref, linkLabel: "Open the idea",
      body: `The call to keep ${idea} separate was undone. The group is waiting for a decision again.` }
  }
  if (c.decision === "keep_separate") {
    return { ...base, kind: "kept_separate", title: "Your idea was kept separate and linked", link: ownHref, linkLabel: "Open the idea",
      body: `${idea} stays its own idea, linked to the other ${c.memberCount - 1} in its group. Its review goes on as before.` }
  }
  const combinedTitle = `"${c.combinedTitle ?? ""}"`
  switch (person.kind) {
    case "lead_reviewer":
      return { ...base, kind: "combined", title: "A combined idea is waiting for your review", link: combinedHref, linkLabel: "Review the combined idea", submissionId: c.combinedId,
        body: `${combinedTitle} brings together ${c.memberCount} ideas from ${c.officeIds.map(shortOffice).join(", ")}. Answers already given on the ${c.leadIdeaOfficeId ? shortOffice(c.leadIdeaOfficeId) : lead} idea are drafts to confirm.` }
    case "reviewer":
      return { ...base, kind: "combined", title: "A review you had open was closed", link: combinedHref, linkLabel: "See the combined idea",
        body: `${idea} was combined into ${combinedTitle}. Its review moves to the ${lead} reviewer. Nothing more is needed from you.` }
    case "next_step_owner":
      return { ...base, kind: "combined", title: "An idea you own a next step on was combined", link: combinedHref, linkLabel: "Open the combined idea",
        body: `${idea} is now part of ${combinedTitle}, led by ${lead}. Owner: ${c.ownerName ?? ""}.` }
    default:
      // The submitter of the lead idea: his own idea leads, so he is not told it was "combined into another".
      if (person.kind === "sender" && c.leadId && person.submissionId === c.leadId) {
        return { ...base, kind: "combined", title: "Your idea now leads a combined idea", link: combinedHref, linkLabel: "Open the combined idea",
          body: `${idea} now brings together ${c.memberCount} ideas from ${c.officeIds.map(shortOffice).join(", ")}. You stay the owner; the ${lead} reviewer reviews it once.` }
      }
      return { ...base, kind: "combined", title: "Your idea was combined into another", link: combinedHref, linkLabel: "Open the combined idea",
        body: `${idea} is now part of ${combinedTitle}, led by ${lead}. Owner: ${c.ownerName ?? ""}.` }
  }
}

/** The same words, through the office's channel. */
export function channelMessage(u: NewUpdate, c: Pick<Ctx, "reason" | "decidedBy">): string {
  return `Keystone · ${u.title}. ${u.body} Decided by ${c.decidedBy}. Reason: ${c.reason.trim()} Open it in Keystone.`
}

export const toldHeadline = (n: number) => `Told ${n} ${n === 1 ? "person" : "people"}`
