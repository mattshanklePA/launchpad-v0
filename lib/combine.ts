// FIX-28 (ES2): an overlap decision does something. Pure logic, no I/O: builds
// the combined idea, the patches for the members, and who is told. Callers
// (lib/combineActions.ts) do the writes. Nothing here runs on a site that has
// no combine (the gate is `features.cockpitLook`, read by the screens).

import type { Submission } from "@/lib/submissions"
import type { RationalizationCluster } from "@/lib/rationalization"
import { getStatus, getBusinessUnit, getOwnerEmail, businessUnitLabel } from "@/lib/reviewWorkflow"
import { getTenant } from "@/lib/tenant"
import type { TenantConfig } from "@/lib/tenant/types"
import { compareProfiles } from "@/lib/programProfiles"

export type TeamUser = { email: string; name: string; role: string; businessUnit?: string | null; office?: string | null }
export type CombineDecision = "consolidated" | "keep_separate"
export type ToldKind = "sender" | "reviewer" | "lead_reviewer" | "next_step_owner"
export type Told = { email: string; name: string; why: string; kind: ToldKind; submissionId?: string }

/** "Acquisition, Training and Readiness (AT&R)" reads "AT&R". */
export function shortOffice(unit: string): string {
  const label = businessUnitLabel(unit)
  const m = label.match(/\(([^)]+)\)\s*$/)
  return m ? m[1] : label
}

type Fd = Record<string, any>
const fd = (s: Submission): Fd => (s.formData ?? {}) as unknown as Fd
const titleOf = (s: Submission): string => String(fd(s).useCaseTitle || "").trim() || s.id

export const COMBINE_LINE_FIELDS = [
  { key: "problem", label: "The problem", from: ["coreProblem", "problemDefinition"] },
  { key: "users", label: "Who uses it", from: ["targetUserSummary", "targetUserContext"] },
  { key: "data", label: "Data", from: ["trainingDataDescription"] },
  { key: "benefits", label: "Benefits", from: ["userValueSummary", "businessValueSummary"] },
] as const

// The lead idea's review answers, carried across as drafts to confirm.
export const DRAFT_KEYS = [
  "highImpact",
  "highImpactReview",
  "rmfProfileReview",
  "involvesSensitiveData",
  "hasPii",
  "stageOfDevelopment",
  "hasATO",
  "systemSource",
  "dataReadiness",
] as const

/** A one-line reason is required for either choice. Null when fine. */
export function checkReason(reason: unknown): string | null {
  return typeof reason === "string" && reason.trim() ? null : "Add a one-line reason. Everyone told will see it."
}

export const isCombinedMember = (s: Submission): boolean => getStatus(s) === "combined" && !!fd(s).combinedInto
export const isCombinedIdea = (s: Submission): boolean => !!fd(s).combinedFrom

/** Every total counts a combined idea's members once, inside the combined idea. */
export function withoutCombinedMembers<T extends Submission>(all: T[]): T[] {
  return all.filter((s) => !isCombinedMember(s))
}

/** The reviewers of an idea: the assigned one, else the office's reviewers. */
export function reviewersOf(s: Submission, users: TeamUser[]): TeamUser[] {
  const email = String(fd(s).assignedReviewerEmail || "").toLowerCase()
  if (email) {
    const u = users.find((x) => x.email.toLowerCase() === email)
    return [u ?? { email, name: String(fd(s).assignedReviewerName || email), role: "reviewer" }]
  }
  const unit = getBusinessUnit(s)
  return users.filter((u) => u.role === "reviewer" && !!unit && u.businessUnit === unit)
}

export function whoIsTold(args: {
  members: Submission[]
  users: TeamUser[]
  decision: CombineDecision
  leadId?: string
  decidedByEmail: string
  /** Undo: a different reason line. */
  undone?: boolean
}): Told[] {
  const { members, users, decision, leadId } = args
  const out = new Map<string, Told>()
  const add = (email: string, name: string, why: string, kind: ToldKind, submissionId?: string) => {
    const key = email.trim().toLowerCase()
    if (!key || key === args.decidedByEmail.toLowerCase() || out.has(key)) return
    out.set(key, { email: key, name: name || key, why, kind, submissionId })
  }
  const combine = decision === "consolidated"
  const lead = members.find((m) => m.id === leadId)
  // Lead reviewer first, so a reviewer who also holds a member review reads as the new reviewer.
  if (combine && lead) for (const r of reviewersOf(lead, args.users)) add(r.email, r.name, `${shortOffice(getBusinessUnit(lead))} reviewer, now reviews the combined idea`, "lead_reviewer", lead.id)
  for (const m of members) {
    const unit = shortOffice(getBusinessUnit(m))
    const sender = String(fd(m).submitterName || "")
    add(getOwnerEmail(m), sender, combine ? (m.id === leadId ? `sent the lead idea (${unit})` : `sent an idea now combined (${unit})`) : `sent an idea in the group (${unit})`, "sender", m.id)
    for (const r of reviewersOf(m, users)) add(r.email, r.name, combine ? `${unit} reviewer, their review is closed` : `${unit} reviewer`, "reviewer", m.id)
    const owner = fd(m).nextStep?.owner
    if (owner?.email) add(String(owner.email), String(owner.name || ""), `owns a next step on an idea in the group (${unit})`, "next_step_owner", m.id)
  }
  return [...out.values()]
}

function lineOf(s: Submission, from: readonly string[], tenant: TenantConfig, key: string): string {
  for (const k of from) {
    const v = fd(s)[k]
    if (typeof v === "string" && v.trim()) return v.trim()
  }
  // Data: where the idea wrote no note, the data its program profile says it would use
  // (the same line the overlap group page shows).
  if (key === "data") return compareProfiles([s], tenant).columns[0]?.profile?.mainData?.trim() ?? ""
  return ""
}

export type CombinedLine = { officeId: string; submissionId: string; text: string }

/** The one line a summary panel shows for a combined idea's field: the lead office's line and how many more offices have one. Null when no line. */
export function combinedSummary(lines: CombinedLine[] | undefined): { text: string; more: number } | null {
  if (!lines || lines.length === 0) return null
  const offices = new Set(lines.map((l) => l.officeId))
  const more = Math.max(0, offices.size - 1)
  return { text: lines[0].text, more }
}

const stoodOf = (s: Submission): string => getStatus(s)

function decisionFields(cluster: RationalizationCluster, decision: CombineDecision, a: { leadId?: string; decidedBy: string; decidedByEmail: string; decidedAt: string; reason: string }) {
  return {
    clusterId: cluster.id,
    decision,
    leadSubmissionId: decision === "consolidated" ? a.leadId : undefined,
    decidedBy: a.decidedBy,
    decidedByEmail: a.decidedByEmail,
    decidedAt: a.decidedAt,
    reason: a.reason.trim(),
  }
}

type PlanBase = {
  cluster: RationalizationCluster
  members: Submission[]
  users: TeamUser[]
  decidedBy: string
  decidedByEmail: string
  decidedAt: string
  reason: string
}

export type CombinePlan = {
  combined: { id: string; submittedAt: string; formData: Record<string, unknown> }
  memberPatches: Record<string, Record<string, unknown>>
  told: Told[]
}

export function planCombine(a: PlanBase & { leadId: string; title: string; combinedId: string; tenant?: TenantConfig }): CombinePlan {
  const lead = a.members.find((m) => m.id === a.leadId)
  if (!lead) throw new Error("The lead idea is not in this group")
  const ordered = [lead, ...a.members.filter((m) => m.id !== a.leadId)]
  const leadUnit = getBusinessUnit(lead)
  const others = [...new Set(ordered.slice(1).map(getBusinessUnit).filter((u) => u && u !== leadUnit))]
  const reviewer = reviewersOf(lead, a.users)[0]
  const told = whoIsTold({ members: a.members, users: a.users, decision: "consolidated", leadId: a.leadId, decidedByEmail: a.decidedByEmail })
  const toldAt = new Set(told.map((t) => t.submissionId))

  const tenant = a.tenant ?? getTenant()
  const lines: Record<string, CombinedLine[]> = {}
  for (const f of COMBINE_LINE_FIELDS) {
    lines[f.key] = ordered.map((m) => ({ officeId: getBusinessUnit(m), submissionId: m.id, text: lineOf(m, f.from, tenant, f.key) })).filter((l) => l.text)
  }
  const drafts: Fd = {}
  for (const k of DRAFT_KEYS) if (fd(lead)[k] !== undefined && fd(lead)[k] !== "") drafts[k] = fd(lead)[k]

  const dec = decisionFields(a.cluster, "consolidated", a)
  const lf = fd(lead)
  const combinedFormData: Fd = {
    useCaseTitle: a.title.trim() || titleOf(lead),
    useCaseDescription: lf.useCaseDescription || "",
    submitterName: lf.submitterName,
    submitterEmail: lf.submitterEmail,
    submitterRole: lf.submitterRole,
    submitterOffice: lf.submitterOffice,
    submitterSubOffice: lf.submitterSubOffice || "",
    impactedUsersCount: lf.impactedUsersCount || "",
    reviewStatus: "in_review",
    alsoFor: others,
    usersTogether: a.members.map((m) => fd(m).impactedUsersCount).filter(Boolean),
    combinedLines: lines,
    draftFromLead: drafts,
    combinedFrom: {
      ...dec,
      leadSubmissionId: a.leadId,
      members: ordered.map((m) => ({
        id: m.id,
        title: titleOf(m),
        officeId: getBusinessUnit(m),
        sentBy: String(fd(m).submitterName || ""),
        stood: stoodOf(m),
        told: toldAt.has(m.id),
      })),
    },
    history: [
      { at: a.decidedAt, text: `Combined from ${a.members.length} ideas by ${a.decidedBy}. ${told.length} people told.` },
      ...(reviewer ? [{ at: a.decidedAt, text: `Sent to ${reviewer.name}, ${shortOffice(leadUnit)} reviewer.` }] : []),
    ],
    // The combined idea is already decided as a group: no overlap step in its review.
    rationalization: undefined,
  }
  if (reviewer) {
    combinedFormData.assignedReviewerName = reviewer.name
    combinedFormData.assignedReviewerEmail = reviewer.email
  }
  delete combinedFormData.rationalization

  const memberPatches: Record<string, Record<string, unknown>> = {}
  for (const m of a.members) {
    memberPatches[m.id] = {
      reviewStatus: "combined",
      rationalization: dec,
      combinedInto: {
        combinedId: a.combinedId,
        title: a.title.trim() || titleOf(lead),
        leadOfficeId: leadUnit,
        ownerName: String(lf.submitterName || ""),
        decidedBy: a.decidedBy,
        decidedAt: a.decidedAt,
        reason: a.reason.trim(),
        previousStatus: getStatus(m),
      },
    }
  }
  return {
    combined: { id: a.combinedId, submittedAt: a.decidedAt, formData: combinedFormData },
    memberPatches,
    told,
  }
}

export type KeepSeparatePlan = { memberPatches: Record<string, Record<string, unknown>>; told: Told[] }

export function planKeepSeparate(a: PlanBase): KeepSeparatePlan {
  const dec = decisionFields(a.cluster, "keep_separate", a)
  const memberPatches: Record<string, Record<string, unknown>> = {}
  for (const m of a.members) {
    memberPatches[m.id] = {
      rationalization: dec,
      linkedIdeas: {
        decidedBy: a.decidedBy,
        decidedAt: a.decidedAt,
        reason: a.reason.trim(),
        others: a.members
          .filter((o) => o.id !== m.id)
          .map((o) => ({ id: o.id, title: titleOf(o), officeId: getBusinessUnit(o), sentBy: String(fd(o).submitterName || "") })),
      },
    }
  }
  return { memberPatches, told: whoIsTold({ members: a.members, users: a.users, decision: "keep_separate", decidedByEmail: a.decidedByEmail }) }
}

export type UndoPlan = { memberPatches: Record<string, Record<string, unknown>>; removeId?: string; told: Told[] }

export function planUndo(a: {
  members: Submission[]
  users: TeamUser[]
  decision: CombineDecision
  leadId?: string
  combinedId?: string
  decidedBy: string
  decidedByEmail: string
  decidedAt: string
}): UndoPlan {
  const memberPatches: Record<string, Record<string, unknown>> = {}
  for (const m of a.members) {
    const prev = fd(m).combinedInto?.previousStatus
    memberPatches[m.id] = {
      rationalization: undefined,
      combinedInto: undefined,
      linkedIdeas: undefined,
      ...(a.decision === "consolidated" && prev ? { reviewStatus: prev } : {}),
    }
  }
  return {
    memberPatches,
    removeId: a.decision === "consolidated" ? a.combinedId : undefined,
    told: whoIsTold({ ...a, undone: true }),
  }
}

const SITE_TIME_ZONE = "America/New_York"
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TIME_ZONE }).format(d)

/** The decision maker can undo until 11:59 pm site time on the day of the call. */
export function canUndoToday(decidedAt: string, now: Date = new Date()): boolean {
  const at = new Date(decidedAt)
  return !Number.isNaN(at.getTime()) && dayKey(at) === dayKey(now)
}
