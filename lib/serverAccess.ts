// Server-side who-sees-what and who-may-write-what (SEC-2). Pure, no I/O.
//
// Reads reuse `visibleSubmissions` (lib/reviewWorkflow.ts) verbatim — the viewer
// is built from the VERIFIED session claims, never from anything the browser sent.
// Writes are authorized here before the route touches the database, and decision
// times (sign-off, department approval, rationalization decision, comment
// timestamps) are stamped by the server from `now`, ignoring browser values.

import type { Submission } from "@/lib/submissions"
import type { SessionClaims } from "@/lib/session/token"
import { getOwnerEmail, getStatus, visibleSubmissions } from "@/lib/reviewWorkflow"
import { isDecisionLocked, lockedWritableKeys } from "@/lib/decisionLock"
import { departmentFinalApprovalEnabled, hasDepartmentTransparency } from "@/lib/bureauSignoff"
import { tenantHasBureauTier } from "@/lib/rationalization"
import { getTenant } from "@/lib/tenant"
import { RISK_QUESTION_KEYS } from "@/lib/riskQuestions"
import type { ToolInUse } from "@/lib/tenant/types"
import { buildReuseCheck, sentMeansStored } from "@/lib/reuseCheck"
import { OPEN_STATUSES } from "@/lib/alreadyHave"
import { hasEnoughWords, readReviewerStep, reviewerDecidesEnabled, REASON_REQUIRED_MESSAGE } from "@/lib/reviewerDecision"

export function viewerFromSession(session: SessionClaims) {
  return {
    role: session.role as string,
    email: session.email,
    businessUnit: session.businessUnit || undefined,
    office: session.office || undefined,
  }
}

export function visibleToSession(all: Submission[], session: SessionClaims): Submission[] {
  return visibleSubmissions(all, viewerFromSession(session))
}

export type WriteDecision =
  | { ok: true; formData: Record<string, unknown> }
  | { ok: false; status: 403 | 409 | 422; error: string }

type Json = Record<string, unknown>

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {})
const deny = (error: string): WriteDecision => ({ ok: false, status: 403, error })
const needReason = (): WriteDecision => ({ ok: false, status: 422, error: REASON_REQUIRED_MESSAGE })
// The new-record form starts `highImpact` as "", so "" and absent are the same answer.
const sameAnswer = (a: unknown, b: unknown) => same(a === "" ? undefined : a, b === "" ? undefined : b)

// Keys a submitter may never change: review outcome and everything a reviewer records.
const REVIEWER_ONLY_KEYS = [
  "bureauSignoff",
  "departmentApproval",
  "rationalization",
  "assignedReviewerName",
  "assignedReviewerEmail",
  // F7-1 (#344): the reviewer's answers. No intake screen writes these (the
  // intake form only carries the empty `highImpact` default), so an idea's
  // owner may never set them.
  "highImpact",
  "highImpactReview",
  "rmfProfileReview",
  // F7-2 (#345): the fields-save record (who chose which field, and when).
  "governanceCaptureReview",
] as const

function stampComments(incoming: unknown, existing: unknown, session: SessionClaims, now: string, asRole: string) {
  const prev = Array.isArray(existing) ? (existing as Json[]) : []
  const next = Array.isArray(incoming) ? (incoming as Json[]) : []
  return next.map((c, i) =>
    i < prev.length ? c : { ...c, authorName: session.name, authorRole: asRole, createdAt: now },
  )
}

const LOCKED_ERROR =
  "This record has been decided and signed off, so it is locked. Contact the office to reopen it."

// Reviewer decides (F7-1): where the tenant has it on, a changed high-impact or
// risk-framework answer is stamped (name, email, time) by the server, and one
// that differs from Plumb's suggestion must carry a reason. The suggestion is
// worked out here from the stored record (`source`), never from the browser.
// Mutates `incoming`; returns a refusal or undefined.
function stampReviewerAnswers(incoming: Json, prev: Json, source: Json, session: SessionClaims, now: string): WriteDecision | undefined {
  if (!sameAnswer(incoming.highImpact, prev.highImpact) && incoming.highImpact !== "" && incoming.highImpact !== undefined) {
    const sent = obj(incoming.highImpactReview)
    const reason = typeof sent.reason === "string" ? sent.reason.trim() : undefined
    const read = readReviewerStep("highImpact", { ...source, highImpact: incoming.highImpact, highImpactReview: { reason } })
    if (read.reasonNeeded && !read.reasonPresent) return needReason()
    incoming.highImpactReview = {
      suggested: read.suggestion,
      ...(read.reasonNeeded ? { reason } : {}),
      byName: session.name,
      byEmail: session.email,
      at: now,
    }
  } else if (prev.highImpactReview !== undefined) {
    incoming.highImpactReview = prev.highImpactReview
  } else {
    delete incoming.highImpactReview
  }

  // F7-2 (#345): the fields save. `highImpact` is answered on its own step, so
  // it can't ride along with a fields save; the review (name, email, time) is
  // stamped here, and a field chosen earlier keeps its own name and time.
  const gr = incoming.governanceCaptureReview
  if (gr !== undefined && !same(gr, prev.governanceCaptureReview)) {
    const sent = obj(gr)
    const sentEntries = Array.isArray(sent.entries) ? (sent.entries as Json[]) : []
    if (sentEntries.some((e) => obj(e).field === "highImpact") || !sameAnswer(incoming.highImpact, prev.highImpact)) {
      return deny("The high-impact answer is given on its own step, not with the fields")
    }
    const prevEntries = Array.isArray(obj(prev.governanceCaptureReview).entries) ? (obj(prev.governanceCaptureReview).entries as Json[]) : []
    incoming.governanceCaptureReview = {
      entries: sentEntries.map((e) => {
        if (e.decision !== "chosen") return e
        const old = prevEntries.find((p) => p.field === e.field && p.decision === "chosen" && same(p.finalValue, e.finalValue))
        return { ...e, byName: old?.byName ?? session.name, at: old?.at ?? now }
      }),
      byName: session.name,
      byEmail: session.email,
      at: now,
    }
  }

  const rr = incoming.rmfProfileReview
  if (rr !== undefined && !same(rr, prev.rmfProfileReview)) {
    const sent = obj(rr)
    // FIX-42 (ES2): the four risk answers can arrive in this same save (step 2 of the review). Plumb's
    // suggestion is read with them, as the review screen shows it; it is still worked out here, never taken from the browser.
    const riskInSave = Object.fromEntries(RISK_QUESTION_KEYS.filter((k) => incoming[k] !== undefined).map((k) => [k, incoming[k]]))
    const proposed = readReviewerStep("rmf", { ...source, ...riskInSave }).suggestion
    const overridden = sent.decision === "overridden" && typeof sent.overriddenOverall === "string" && sent.overriddenOverall !== proposed
    const notes = typeof sent.notes === "string" ? sent.notes.trim() : undefined
    if (overridden && !hasEnoughWords(notes)) return needReason()
    incoming.rmfProfileReview = {
      decision: overridden ? "overridden" : "confirmed",
      proposedOverall: proposed,
      ...(overridden ? { overriddenOverall: sent.overriddenOverall } : {}),
      ...(notes ? { notes } : {}),
      byName: session.name,
      byEmail: session.email,
      at: now,
    }
  }
  return undefined
}

// Whether the active site has "Do we already have this?" on. A missing setting
// means off (FIX-10).
export function alreadyHaveEnabled(): boolean {
  return getTenant().features.alreadyHave === true
}

// F9-2a (#371), FIX-10: the owner may set `reuseCheck` only while the idea is a
// draft or waiting for information, whatever their role. Nobody else changes it,
// and after sending nobody does. A changed value is rebuilt here (titles from
// the server's own lookup, time from `now`); an unchanged one, including the
// sent shape that means the same as the stored one, is kept as stored.
// With the site's setting off the value is dropped, not refused.
function applyReuseCheck(
  incoming: Json,
  prev: Json,
  opts: { enabled: boolean; ownerMayEdit: boolean; toolsInUse: ToolInUse[]; approvedIdeas: Submission[]; now: string; session: SessionClaims },
): WriteDecision | undefined {
  if (same(incoming.reuseCheck, prev.reuseCheck)) return undefined
  if (prev.reuseCheck !== undefined && sentMeansStored(incoming.reuseCheck, prev.reuseCheck)) {
    incoming.reuseCheck = prev.reuseCheck
    return undefined
  }
  if (!opts.enabled) {
    if (prev.reuseCheck === undefined) delete incoming.reuseCheck
    else incoming.reuseCheck = prev.reuseCheck
    return undefined
  }
  if (!opts.ownerMayEdit) return deny("That answer can no longer be changed")
  if (incoming.reuseCheck === undefined) { delete incoming.reuseCheck; return undefined }
  const built = buildReuseCheck({
    sent: incoming.reuseCheck,
    toolsInUse: opts.toolsInUse,
    approvedIdeas: opts.approvedIdeas,
    now: opts.now,
    // FIX-11: an approved idea, or an open one the sender may already see
    // (checked here too, not only in the route).
    isApproved: (s) =>
      getStatus(s) === "approved" ||
      (OPEN_STATUSES.includes(getStatus(s)) && visibleToSession([s], opts.session).length > 0),
  })
  if (!built.ok) return { ok: false, status: 422, error: built.error }
  incoming.reuseCheck = built.value
  return undefined
}

export function authorizeWrite(args: {
  session: SessionClaims
  existing: Submission | null
  formData: Json
  now: string
  /** Defaults to the active tenant; injectable for tests. */
  bureauTier?: boolean
  /** Defaults to the active tenant's `departmentFinalApproval`; injectable for tests. */
  departmentFinalApproval?: boolean
  /** Defaults to the active tenant's `reviewerDecides`; injectable for tests. */
  reviewerDecides?: boolean
  /** Defaults to the active tenant's `toolsInUse`; injectable for tests. */
  toolsInUse?: ToolInUse[]
  /** Defaults to the active site's `features.alreadyHave` (missing = off); injectable for tests. */
  alreadyHave?: boolean
  /** Approved ideas the server loaded, for checking `reuseCheck` ids. */
  approvedIdeas?: Submission[]
  /**
   * FIX-9 (#388): the reviewer on file for a business unit. The server uses it to
   * route a submitter's send; the browser no longer sends a reviewer.
   */
  reviewerForUnit?: (unit: string) => { name: string; email: string } | null
}): WriteDecision {
  const { session, existing, now } = args
  const incoming: Json = { ...args.formData }
  const prev: Json = existing ? obj(existing.formData) : {}
  const me = session.email.toLowerCase()

  // IB-1: `nextStep` is changed only through /api/next-step. Put the stored value
  // back (or drop the key) before the lock check, so a stale browser copy never
  // causes a 409 on an unrelated save, such as a comment on a cleared idea.
  if (prev.nextStep !== undefined) incoming.nextStep = prev.nextStep
  else delete incoming.nextStep

  // FIX-28 (ES2): an idea combined into another is read only. A combine, or its undo, writes
  // through /api/combine, not here; nobody changes it from this path (no reviewer acts on it).
  if (existing && prev.combinedInto !== undefined && String(prev.reviewStatus) === "combined") {
    for (const k of new Set([...Object.keys(prev), ...Object.keys(incoming)])) {
      if (!same(incoming[k], prev[k])) return { ok: false, status: 409, error: "This idea was combined into another and is read only" }
    }
  }

  // Decided records are locked (#271): only comments, plus the two decisions
  // that come after sign-off (rationalization, department approval), may
  // change (FIX-1; see lockedWritableKeys). The one way
  // out is an admin reopening on purpose, i.e. moving the status away from the
  // decision; that write may carry other changes with it.
  if (existing && isDecisionLocked(prev, args.bureauTier ?? tenantHasBureauTier())) {
    const reopening = session.role === "admin" && String(incoming.reviewStatus ?? prev.reviewStatus) !== String(prev.reviewStatus)
    if (!reopening) {
      const writable = lockedWritableKeys({
        role: session.role,
        departmentFinalApproval: args.departmentFinalApproval ?? departmentFinalApprovalEnabled(),
        hasDepartmentTransparency: hasDepartmentTransparency(viewerFromSession(session)),
      })
      for (const k of new Set([...Object.keys(prev), ...Object.keys(incoming)])) {
        if (!writable.has(k) && !same(incoming[k], prev[k])) return { ok: false, status: 409, error: LOCKED_ERROR }
      }
    }
  }

  if (session.role === "submitter") {
    if (existing && getOwnerEmail(existing) !== me) return deny("You can only change your own submissions")
    // FIX-10: a retried send finds the reviewer already on the record; leaving it out is not a change.
    for (const k of ["assignedReviewerName", "assignedReviewerEmail"] as const) {
      if (incoming[k] === undefined && prev[k] !== undefined) incoming[k] = prev[k]
    }
    for (const k of REVIEWER_ONLY_KEYS) {
      const unchanged = k === "highImpact" ? sameAnswer(incoming[k], prev[k]) : same(incoming[k], prev[k])
      if (!unchanged) return deny("Only a reviewer can change that")
    }
    const from = String(prev.reviewStatus || (existing ? "submitted" : "draft"))
    const to = String(incoming.reviewStatus || from)
    const allowed = existing
      ? to === from || (to === "submitted" && ["draft", "needs_info"].includes(from))
      : to === "draft" || to === "submitted"
    if (!allowed) return deny("Only a reviewer can change the status")

    const reuse = applyReuseCheck(incoming, prev, {
      enabled: args.alreadyHave ?? alreadyHaveEnabled(),
      ownerMayEdit: ["draft", "needs_info"].includes(from),
      toolsInUse: args.toolsInUse ?? getTenant().toolsInUse ?? [],
      approvedIdeas: args.approvedIdeas ?? [],
      now,
      session,
    })
    if (reuse) return reuse

    const prevComments = Array.isArray(prev.comments) ? (prev.comments as Json[]) : []
    const nextComments = Array.isArray(incoming.comments) ? (incoming.comments as Json[]) : []
    if (nextComments.length < prevComments.length || !same(nextComments.slice(0, prevComments.length), prevComments)) {
      return deny("Existing comments cannot be changed")
    }
    if (incoming.comments !== undefined) {
      incoming.comments = stampComments(incoming.comments, prev.comments, session, now, "submitter")
    }
    incoming.submitterEmail = session.email

    // FIX-9 (#388): a send (a new idea, or a draft / needs_info record moving to
    // submitted) is routed to the reviewer on file for the idea's unit. The
    // submitter never sets it (refused above); a reviewer already on the record
    // is kept.
    // A new record with no status is stored as "submitted" (the route's default), which is how both intake paths send.
    const sending = existing
      ? to === "submitted" && ["draft", "needs_info"].includes(from)
      : (incoming.reviewStatus || "submitted") === "submitted"
    const unit = typeof incoming.submitterOffice === "string" ? incoming.submitterOffice : ""
    if (sending && unit && !prev.assignedReviewerEmail && args.reviewerForUnit) {
      const reviewer = args.reviewerForUnit(unit)
      if (reviewer) {
        incoming.assignedReviewerName = reviewer.name
        incoming.assignedReviewerEmail = reviewer.email
      }
    }
    return { ok: true, formData: incoming }
  }

  // reviewer / admin: the target must be inside their scope (same rule as reads).
  const candidate: Submission = existing ?? {
    id: "new",
    submittedAt: now,
    formData: incoming as Submission["formData"],
  }
  if (visibleToSession([candidate], session).length === 0) return deny("That submission is outside your scope")

  // FIX-10: the owner may answer whatever their role, on a new record or on their own draft / needs_info idea.
  const ownsIt = !existing || getOwnerEmail(existing) === me
  const ownStatus = String(prev.reviewStatus || "submitted")
  const reuse = applyReuseCheck(incoming, prev, {
    enabled: args.alreadyHave ?? alreadyHaveEnabled(),
    ownerMayEdit: !existing || (ownsIt && ["draft", "needs_info"].includes(ownStatus)),
    toolsInUse: args.toolsInUse ?? getTenant().toolsInUse ?? [],
    approvedIdeas: args.approvedIdeas ?? [],
    now,
    session,
  })
  if (reuse) return reuse

  const bs = incoming.bureauSignoff
  if (bs !== undefined && !same(bs, prev.bureauSignoff)) {
    incoming.bureauSignoff = { ...obj(bs), signedOffByName: session.name, signedOffByEmail: session.email, signedOffAt: now }
  }
  const da = incoming.departmentApproval
  if (da !== undefined && !same(da, prev.departmentApproval)) {
    incoming.departmentApproval = { ...obj(da), byName: session.name, byEmail: session.email, at: now }
  }
  const ra = incoming.rationalization
  if (ra !== undefined && !same(ra, prev.rationalization)) {
    incoming.rationalization = { ...obj(ra), decidedBy: session.name, decidedAt: now }
  }
  if (args.reviewerDecides ?? reviewerDecidesEnabled()) {
    const refused = stampReviewerAnswers(incoming, prev, existing ? prev : incoming, session, now)
    if (refused) return refused
  }
  if (incoming.comments !== undefined) {
    incoming.comments = stampComments(incoming.comments, prev.comments, session, now, session.role)
  }
  return { ok: true, formData: incoming }
}

// IB-1: whether the active site has the investment board on. A missing setting means off.
export function investmentBoardEnabled(): boolean {
  return getTenant().features.investmentBoard === true
}

export type NextStepAccess = { ok: true } | { ok: false; status: 403 | 409; error: string }

// IB-1: who may make a next-step change. The idea must be visible to the caller
// and approved. set_track: admin only. update: the owner (email match) or an
// admin. suggest: reviewer or admin.
export function authorizeNextStep(args: {
  session: SessionClaims
  existing: Submission
  change: { type?: unknown }
}): NextStepAccess {
  const { session, existing, change } = args
  if (visibleToSession([existing], session).length === 0) return { ok: false, status: 403, error: "That submission is outside your scope" }
  if (getStatus(existing) !== "approved") return { ok: false, status: 409, error: "Only an approved idea has a next step" }
  const role = session.role as string
  switch (change.type) {
    case "set_track":
      return role === "admin" ? { ok: true } : { ok: false, status: 403, error: "Only the decision maker can choose the next step" }
    case "update": {
      const owner = (obj(existing.formData).nextStep as { owner?: { email?: string } | null } | undefined)?.owner?.email
      const isOwner = !!owner && owner.toLowerCase() === session.email.toLowerCase()
      return role === "admin" || isOwner ? { ok: true } : { ok: false, status: 403, error: "Only the owner or the decision maker can update this" }
    }
    case "suggest":
      return role === "admin" || role === "reviewer" ? { ok: true } : { ok: false, status: 403, error: "Only a reviewer can suggest a next step" }
    default:
      return { ok: false, status: 403, error: "Unknown change" }
  }
}
