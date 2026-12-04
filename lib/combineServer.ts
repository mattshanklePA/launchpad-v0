// FIX-28 (ES2): the server side of an overlap decision. All the I/O comes in
// through `CombineIO`, so the rules (who may decide, the reason, the undo
// window, a failed channel) are tested without a database. Used only by
// app/api/combine/route.ts, and only where the site has a combine.

import type { Submission } from "@/lib/submissions"
import type { TenantConfig } from "@/lib/tenant"
import type { Notifier } from "@/lib/ports/notify"
import { clusterDuplicates, getRationalization } from "@/lib/rationalization"
import { getBusinessUnit } from "@/lib/reviewWorkflow"
import {
  canUndoToday,
  checkReason,
  planCombine,
  planKeepSeparate,
  planUndo,
  type CombineDecision,
  type TeamUser,
  type Told,
} from "@/lib/combine"
import { buildUpdate, type NewUpdate } from "@/lib/updates"
import { notifyCombineDecision } from "@/lib/combineNotify"

export type CombineRequest = {
  action: "combine" | "keep_separate" | "undo"
  clusterId: string
  leadId?: string
  title?: string
  reason?: string
}
export type Actor = { name: string; email: string; role: string }

export type CombineIO = {
  loadSubmissions(): Promise<Submission[]>
  loadUsers(): Promise<TeamUser[]>
  /** Merge `patch` over the stored form data (an undefined value removes the key), or create the record. */
  save(id: string, submittedAt: string, patch: Record<string, unknown>): Promise<void>
  remove(id: string): Promise<void>
  addUpdates(rows: NewUpdate[]): Promise<void>
  getNotifier: () => Notifier
  /** Whether the actor may see (and so decide on) every one of these. */
  inScope(members: Submission[]): boolean
  now(): Date
  newId(): string
}

export type CombineResult =
  | { ok: true; told: Told[]; combinedId?: string }
  | { ok: false; status: number; error: string }

const fail = (status: number, error: string): CombineResult => ({ ok: false, status, error })
const titleOf = (s: Submission) => String((s.formData as unknown as Record<string, unknown>).useCaseTitle || "").trim() || s.id

export async function runCombine(req: CombineRequest, actor: Actor, io: CombineIO, tenant: TenantConfig): Promise<CombineResult> {
  if (!tenant.features.cockpitLook) return fail(404, "Not available on this site")
  if (actor.role !== "admin" && actor.role !== "reviewer") return fail(403, "Only a reviewer can decide an overlap")

  const all = await io.loadSubmissions()
  const cluster = clusterDuplicates(all, tenant).find((c) => c.id === req.clusterId)
  if (!cluster) return fail(404, "That group does not exist, or it is already resolved")
  const byId = new Map(all.map((s) => [s.id, s]))
  const members = cluster.memberIds.map((id) => byId.get(id)).filter((s): s is Submission => !!s)
  if (!io.inScope(members)) return fail(403, "That group is outside your scope")

  const users = await io.loadUsers()
  const now = io.now()
  const decidedAt = now.toISOString()
  const existing = members.map(getRationalization).find((r) => r?.clusterId === cluster.id)
  const base = { cluster, members, users, decidedBy: actor.name || actor.email, decidedByEmail: actor.email, decidedAt }

  let told: Told[]
  let ctxDecision: CombineDecision
  let ctx: { reason: string; combinedId?: string; combinedTitle?: string; leadOfficeId?: string; ownerName?: string; leadId?: string; undone?: boolean; decidedBy: string; decidedAt: string }
  let combinedId: string | undefined

  if (req.action === "undo") {
    if (!existing) return fail(409, "There is no decision to undo")
    const combinedInto = (members[0].formData as unknown as Record<string, any>).combinedInto
    ctxDecision = existing.decision
    if (existing.decision === "consolidated" && combinedInto) {
      const by = String((existing as unknown as Record<string, unknown>).decidedByEmail || "").toLowerCase()
      if (!by || by !== actor.email.toLowerCase()) return fail(403, "Only the person who combined these can undo it")
      if (!canUndoToday(existing.decidedAt, now)) return fail(409, "A combine can be undone until 11:59 pm on the day it was made")
    }
    const plan = planUndo({ members, users, decision: existing.decision, leadId: existing.leadSubmissionId, combinedId: combinedInto?.combinedId, decidedBy: base.decidedBy, decidedByEmail: actor.email, decidedAt })
    for (const m of members) await io.save(m.id, m.submittedAt, plan.memberPatches[m.id])
    if (plan.removeId) await io.remove(plan.removeId)
    told = plan.told
    combinedId = plan.removeId
    ctx = { reason: String((existing as unknown as Record<string, unknown>).reason || "Undone by the decision maker"), combinedId, combinedTitle: combinedInto?.title, leadId: existing.leadSubmissionId, undone: true, decidedBy: base.decidedBy, decidedAt }
  } else {
    if (existing) return fail(409, "This group already has a decision")
    const bad = checkReason(req.reason)
    if (bad) return fail(422, bad)
    const reason = String(req.reason)
    if (req.action === "combine") {
      if (!req.leadId || !cluster.memberIds.includes(req.leadId)) return fail(422, "Pick the idea that leads")
      combinedId = io.newId()
      const lead = byId.get(req.leadId)!
      const title = (req.title ?? "").trim() || titleOf(lead)
      const plan = planCombine({ ...base, reason, leadId: req.leadId, title, combinedId })
      await io.save(plan.combined.id, plan.combined.submittedAt, plan.combined.formData)
      try {
        for (const m of members) await io.save(m.id, m.submittedAt, plan.memberPatches[m.id])
      } catch (error) {
        await io.remove(plan.combined.id).catch(() => undefined)
        throw error
      }
      told = plan.told
      ctxDecision = "consolidated"
      ctx = { reason, combinedId, combinedTitle: title, leadOfficeId: getBusinessUnit(lead), ownerName: String((lead.formData as unknown as Record<string, unknown>).submitterName || ""), leadId: req.leadId, decidedBy: base.decidedBy, decidedAt }
    } else {
      const plan = planKeepSeparate({ ...base, reason })
      for (const m of members) await io.save(m.id, m.submittedAt, plan.memberPatches[m.id])
      told = plan.told
      ctxDecision = "keep_separate"
      ctx = { reason, decidedBy: base.decidedBy, decidedAt }
    }
  }

  // Everyone told: a stored Update (best effort) and the same words by the channel (best effort).
  const rows: NewUpdate[] = told.map((t) => {
    const own = byId.get(t.submissionId ?? "")
    const lead = ctx.leadId ? byId.get(ctx.leadId) : undefined
    return buildUpdate(t, {
      decision: ctxDecision,
      undone: ctx.undone,
      decidedBy: ctx.decidedBy,
      decidedAt: ctx.decidedAt,
      reason: ctx.reason,
      ideaTitle: own ? titleOf(own) : ctx.combinedTitle ?? "",
      combinedId: ctx.combinedId,
      leadId: ctx.leadId,
      combinedTitle: ctx.combinedTitle,
      leadOfficeId: ctx.leadOfficeId,
      ownerName: ctx.ownerName,
      memberCount: members.length,
      officeIds: [...new Set(members.map(getBusinessUnit))],
      leadIdeaOfficeId: lead ? getBusinessUnit(lead) : undefined,
    })
  })
  try {
    await io.addUpdates(rows)
  } catch (error) {
    console.error("runCombine: could not store the updates:", error)
  }
  await notifyCombineDecision(io.getNotifier, rows, { reason: ctx.reason, decidedBy: ctx.decidedBy })
  return { ok: true, told, combinedId }
}
