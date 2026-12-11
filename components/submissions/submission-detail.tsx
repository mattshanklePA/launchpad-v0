"use client"

import { optionLabel } from "@/lib/optionLabel"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { getCachedUsers } from "@/lib/dataCache"
import { deciderOfficeId } from "@/lib/bureauSignoff"
import { decidedRiskFact } from "@/lib/portfolioReport"
import { buildDecidedFacts, buildRiskFacts } from "@/components/submissions/record-facts"
import { personFromUser, trackOf } from "@/lib/nextSteps"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useRouter, usePathname } from "next/navigation"
import { getSession } from "@/lib/auth"
import { useDataProvider } from "@/components/data-provider"
import {
  getSubmissions,
  setSubmissionStatus,
  addSubmissionComment,
  patchSubmissionFormData,
  type Submission,
} from "@/lib/submissions"
import {
  getStatus,
  getComments,
  type SubmissionComment,
  getBusinessUnit,
  getOffice,
  getAssigneeName,
  businessUnitLabel,
  visibleSubmissions,
  getLifecycleStage,
  statusLabel,
} from "@/lib/reviewWorkflow"
import { findSimilar } from "@/lib/similarity"
import { determineReportability, type ReportabilityStatus } from "@/lib/ombReportability"
import { determineHighImpact } from "@/lib/highImpactDetermination"
import { determineConsolidation } from "@/lib/ombConsolidation"
import {
  clusterDuplicates,
  clusterForSubmission,
  getRationalization,
  rationalizationBlockReason,
  tenantHasBureauTier,
} from "@/lib/rationalization"
import {
  getBureauSignoff,
  getDepartmentApproval,
  buildBureauSignoffPatch,
  buildDepartmentApprovalPatch,
  hasDepartmentTransparency,
  departmentFinalApprovalEnabled,
  type SignoffDecision,
} from "@/lib/bureauSignoff"
import { getPlumbRead, draftGovernanceFields } from "@/app/actions"
import { pushApprovedSubmission } from "@/app/systemConnector-actions"
import { getTenant, type TenantConfig } from "@/lib/tenant"
import { lastSection } from "@/lib/lastSection"
import { tenantCopy } from "@/lib/tenant/copy"
import { decisionReasonComment, decisionReasonText, saveDecisionReason } from "@/lib/decisionReason"
import {
  rmfBadgeClass,
  rmfFunctionStatusBadgeClass,
  RMF_FUNCTION_LABELS,
  RMF_FUNCTION_ORDER,
  RMF_FUNCTION_STATUS_LABELS,
  RMF_OVERALL_LABELS,
  type RmfRiskLevel,
} from "@/lib/nistRmf"
import { resolveRmfProfile, buildRmfProfileReviewPatch } from "@/lib/rmfProfileReview"
import {
  applicableGovernanceFields,
  applicableGovernanceFieldsForDisplay,
  getGovernanceCaptureReview,
  governanceFieldCounts,
  governanceFieldCountsSentence,
  governanceFieldValueLabel,
  type GovernanceFieldDraft,
} from "@/lib/governanceCapture"
import { FIELD_REGISTRY_BY_KEY } from "@/lib/fieldRegistry"
import { buildActivity } from "@/lib/activity"
import { LockedGovernanceChecklist } from "@/components/submissions/locked-governance"
import { isDecisionLocked } from "@/lib/decisionLock"
import { GovernanceCapturePanel } from "@/components/submissions/governance-capture-panel"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GlossaryTerm } from "@/components/launchpad/glossary-term"
import { RationalizationPanel } from "@/components/admin/rationalization-panel"
import { ChecklistItem } from "@/components/submissions/checklist-item"
import { DecisionTab } from "@/components/submissions/decision-tab"
import { ComplianceGrid, type ComplianceGridItem } from "@/components/submissions/compliance-grid"
import { ReviewerHeader } from "@/components/submissions/reviewer-header"
import { SimilarWorkAtIntake } from "@/components/submissions/similar-work-at-intake"
import { ReviewerRail } from "@/components/submissions/reviewer-rail"
import { ReviewProcess } from "@/components/submissions/review-process"
import { ReviewStepList } from "@/components/submissions/review-step-list"
import { reviewerDecidesEnabled } from "@/lib/reviewerDecision"
import { ReviewProcessRail } from "@/components/submissions/review-process-rail"
import { ReviewProcessLoading } from "@/components/submissions/review-process-loading"
import { fieldsStepSettled, riskStepSettled, withConfirmedRiskOverall } from "@/lib/riskQuestions"
import { buildReviewSteps, defaultReviewStep, isOwnIdea, missingBeforeApproval, type ReviewStepKey } from "@/lib/reviewSteps"
import { PlumbMark } from "@/components/branding/plumb-mark"
import { SectionTitle } from "@/components/cockpit"
import { CombinedIdeaPanels, LinkedIdeasPanel, MemberCombinedRecord } from "@/components/submissions/combined-panels"
import { DecisionBlock, KeyFacts, RecordBandContent, type KeyFact } from "@/components/submissions/record-cockpit"
import { cn } from "@/lib/utils"
import { STATUS_BADGE_CLASS } from "@/lib/statusTokens"
import { PRIMARY_COLUMN_CLASS } from "@/lib/layoutTokens"
import { formatDays, timeToDecision } from "@/lib/timeToDecision"
import { formatKeystoneDate, recordPlaceShortLabel, shortBusinessUnitLabel, uniqueSlugTail } from "@/components/dashboard/command-center-data"
import { isJustSubmitted } from "@/lib/dateFormat"
import {
  ArrowLeft, ArrowRight, Check, X, ShieldCheck, AlertTriangle, Copy, ChevronDown,
} from "lucide-react"

type Assist = NonNullable<Awaited<ReturnType<typeof getPlumbRead>>["read"]>

const HIGH_IMPACT_BADGE_LABELS: Record<string, string> = {
  high_impact: "High-impact",
  presumed_not_high_impact: "Presumed, but not high-impact",
  not_high_impact: "Not high-impact",
}

// Underline-tab styling (mock 07 Reviewer Detail - Decided.dc.html, DIVERGENCES.md
// item 5): overrides components/ui/tabs.tsx's default pill/bg-muted look for
// this page only — every other Tabs usage (app/admin/page.tsx) keeps the
// shared default, so the base component itself isn't touched.
// F7-4 (#347), ES2: how long the waiting state may last before it gives up on a call that has not come back.
const WAIT_LIMIT_MS = 90_000
const TABS_LIST_CLASS = "h-auto w-full items-center justify-start gap-1 rounded-none border-b border-border bg-transparent p-0"
const TAB_TRIGGER_CLASS = "h-auto shrink-0 rounded-none border-b-2 border-transparent px-4 py-2.5 font-heading text-[14px] font-semibold text-muted-foreground shadow-none data-[state=active]:border-keystone-activeBlue data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"

// NL-6 (#287): ES2 cockpit tabs: square, amber rule under the active tab.
const COCKPIT_TABS_LIST_CLASS = "h-auto w-full items-center justify-start gap-1 rounded-none border-b border-[var(--ks-limestone-dark)] bg-transparent p-0"
const COCKPIT_TAB_TRIGGER_CLASS = "h-auto shrink-0 rounded-none border-b-[3px] border-transparent px-4 py-2.5 font-heading text-[14px] font-semibold text-[var(--ks-ink-700)] shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)] data-[state=active]:border-[var(--ks-amber)] data-[state=active]:bg-transparent data-[state=active]:text-[var(--ks-ink-900)] data-[state=active]:shadow-none"

function newCommentId() {
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function reportabilityLabels(tenant: TenantConfig): Record<ReportabilityStatus, string> {
  const short = tenant.inventoryShortLabel
  return {
    reportable: `Reportable to ${short}`,
    excluded: `Excluded from ${tenant.inventoryLabel}`,
    review: `Needs review (${short})`,
  }
}

// Active blue is reserved for interactive elements (guardrail), so a purely
// informational compliance fact like "reportable" reads neutral ink, not
// blue — only "review" (needs a reviewer decision) earns the amber
// attention color.
const REPORTABILITY_CLASSES: Record<ReportabilityStatus, string> = {
  reportable: STATUS_BADGE_CLASS.neutral,
  excluded: STATUS_BADGE_CLASS.neutral,
  review: STATUS_BADGE_CLASS.attention,
}

function RiskRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", ok ? STATUS_BADGE_CLASS.healthy : STATUS_BADGE_CLASS.alert)}>
      {ok ? <ShieldCheck className="w-3 h-3 mr-1" /> : <AlertTriangle className="w-3 h-3 mr-1" />}
      {label}
    </Badge>
  )
}

export function SubmissionDetail({ id }: { id: string }) {
  const tenant = getTenant()
  const tiers = tenant.tierLabels
  const router = useRouter()
  const pathname = usePathname()
  const { loaded, refetchSubmissions } = useDataProvider()
  const [sub, setSub] = useState<Submission | null>(null)
  const [ready, setReady] = useState(false)
  const [assist, setAssist] = useState<Assist | null>(null)
  const [assisting, setAssisting] = useState(false)
  const [assistSavedAt, setAssistSavedAt] = useState<string | null>(null)
  // F7-4 (#347), ES2: the read failed or returned nothing, or a call ran past WAIT_LIMIT_MS.
  const [readFailed, setReadFailed] = useState(false)
  const [waitedTooLong, setWaitedTooLong] = useState(false)
  const [comment, setComment] = useState("")
  const [busy, setBusy] = useState(false)
  const [rmfOverrideNote, setRmfOverrideNote] = useState("")
  const [rmfOverriding, setRmfOverriding] = useState(false)
  const [complianceOpen, setComplianceOpen] = useState(false)
  const [governanceExpanded, setGovernanceExpanded] = useState(false)
  const [highlightedItem, setHighlightedItem] = useState<"dispose" | "rationalization" | null>(null)
  const [tab, setTab] = useState("decision")
  // RD-6 (issue #207): the guided review process's current step + escape
  // hatch out of the pre-resolution loading page. `currentStepKey` stays
  // null until the reviewer navigates — the render path falls back to
  // `defaultReviewStep` (the first unsettled step) rather than syncing it
  // via an effect, so there's nothing to keep in sync.
  const [currentStepKey, setCurrentStepKey] = useState<ReviewStepKey | null>(null)
  const [forceShowSteps, setForceShowSteps] = useState(false)
  const [governanceDraft, setGovernanceDraft] = useState<GovernanceFieldDraft | null>(null)
  const ranRef = useRef(false)
  const govDraftRanRef = useRef(false)
  const rationalizationRef = useRef<HTMLLIElement>(null)
  const pinnedStepRef = useRef<ReviewStepKey | null>(null)

  const session = typeof window !== "undefined" ? getSession() : null
  const role = session?.role || "submitter"
  // FIX-46 (ES2): an executive (admin over the whole enterprise) reads ideas; the review controls are the reviewers'.
  const executiveReader = !!getTenant().features.cockpitLook && hasDepartmentTransparency(session)
  const isReviewer = role === "reviewer" || (role === "admin" && !executiveReader)

  // Deep-linkable tabs (`?tab=decision|governance|conversation`, issue #206)
  // — read once on mount, same pattern as app/admin/page.tsx, so no Suspense
  // boundary is needed for a plain query read.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab")
    if (t === "decision" || t === "governance" || t === "conversation") setTab(t)
  }, [])

  const changeTab = (next: string) => {
    setTab(next)
    const params = new URLSearchParams(window.location.search)
    params.set("tab", next)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }

  useEffect(() => {
    if (!loaded) return
    setSub(getSubmissions().find((s) => s.id === id) || null)
    setReady(true)
  }, [loaded, id])

  useEffect(() => {
    if (!sub || ranRef.current || !isReviewer) return
    ranRef.current = true
    setAssisting(true)
    getPlumbRead(sub.id)
      .then((r) => {
        setAssist(r.read)
        setAssistSavedAt(r.savedAt)
        if (!r.read) setReadFailed(true)
      })
      .catch(() => setReadFailed(true))
      .finally(() => setAssisting(false))
  }, [sub, isReviewer])

  // Decided records never re-read on their own; this is the "Produce a read" button.
  const produceRead = () => {
    if (!sub) return
    setAssisting(true)
    getPlumbRead(sub.id, true)
      .then((r) => {
        setAssist(r.read)
        setAssistSavedAt(r.savedAt)
      })
      .finally(() => setAssisting(false))
  }

  // RD-6 (issue #207): drives PlumbProgress's "drafting governance fields"
  // stage on the pre-resolution loading page, and (FIX-2, #338) is the one
  // draft for this open: GovernanceCapturePanel is handed it instead of asking
  // again. A decided record is not drafted on open (the inventory is settled);
  // the locked checklist then shows 0 drafted by Plumb.
  const subStatus = sub ? getStatus(sub) : null
  const subDecided = subStatus === "approved" || subStatus === "rejected"
  useEffect(() => {
    if (!sub || govDraftRanRef.current || !isReviewer || subDecided) return
    govDraftRanRef.current = true
    draftGovernanceFields(sub.formData)
      .then(setGovernanceDraft)
      // A failed draft call hands the panel an empty draft, not an endless wait.
      .catch(() => setGovernanceDraft({}))
  }, [sub, isReviewer, subDecided])

  // F7-4 (#347), ES2: a call that never comes back must not hold the waiting
  // state for ever. Nothing on screen counts toward this; it only ends the wait.
  const waitingOnCalls = isReviewer && !subDecided && (assisting || (!!sub && governanceDraft === null))
  useEffect(() => {
    if (!waitingOnCalls) return
    const t = setTimeout(() => setWaitedTooLong(true), WAIT_LIMIT_MS)
    return () => clearTimeout(t)
  }, [waitingOnCalls])

  // When a reviewer opens a still-"submitted" idea, move it into review.
  const movedRef = useRef(false)
  useEffect(() => {
    if (!sub || movedRef.current || !isReviewer) return
    if (getStatus(sub) !== "submitted") return
    movedRef.current = true
    ;(async () => {
      await setSubmissionStatus(sub.id, "in_review")
      await refetchSubmissions()
      setSub(getSubmissions().find((s) => s.id === id) || null)
    })()
  }, [sub, isReviewer, id, refetchSubmissions])

  const reload = async () => {
    await refetchSubmissions()
    setSub(getSubmissions().find((s) => s.id === id) || null)
  }

  if (!ready) return <div className="text-sm text-muted-foreground">Loading…</div>
  if (!sub) {
    return (
      <div className="space-y-4">
        <Link href="/home" className="text-sm text-uspto-blue-primary hover:underline"><ArrowLeft className="w-4 h-4 inline mr-1" />Back</Link>
        <p className="text-sm text-muted-foreground">Submission not found.</p>
      </div>
    )
  }

  // Same scope as every other list view (lib/reviewWorkflow's
  // visibleSubmissions): a submitter only their own, a bureau-scoped
  // reviewer/admin only their bureau — so a direct link to another bureau's
  // submission doesn't bypass the roll-down.
  const viewer = { role, email: session?.email, businessUnit: session?.businessUnit, office: session?.office }
  const hasAccess = visibleSubmissions([sub], viewer).length > 0
  if (!hasAccess) {
    return (
      <div className="space-y-4">
        <Link href="/home" className="text-sm text-uspto-blue-primary hover:underline"><ArrowLeft className="w-4 h-4 inline mr-1" />Back</Link>
        <p className="text-sm text-muted-foreground">You don&apos;t have access to this submission.</p>
      </div>
    )
  }

  const fd = sub.formData
  const status = getStatus(sub)
  const comments = getComments(sub)
  const decided = status === "approved" || status === "rejected"
  // Scoped to the viewer's visible set too — a bureau-scoped reviewer/admin
  // should only see "similar use case" matches within their own bureau; the
  // cross-bureau duplicate surface is for OS/department-level viewers only.
  const similarMatches = isReviewer ? findSimilar(sub, visibleSubmissions(getSubmissions(), viewer)) : []
  const reportability = determineReportability(fd)
  const highImpactRec = determineHighImpact(fd)
  const consolidation = determineConsolidation(fd)

  // Dispersed bureau sign-off + department approval transparency (lib/bureauSignoff.ts).
  const showBureauTier = tenantHasBureauTier()
  const bureauSignoff = getBureauSignoff(sub)
  const departmentApproval = getDepartmentApproval(sub)
  const isDeptViewer = hasDepartmentTransparency(viewer)
  const deptTierEnabled = departmentFinalApprovalEnabled(tenant)

  // NIST AI RMF profile (lib/nistRmf.ts + lib/rmfProfileReview.ts) — computed
  // at submission and shown to reviewers as a proposal they confirm or
  // override, gated on the tenant's `rmf` feature flag so non-RMF tenants
  // (USPTO/DoW) are unaffected.
  const rmfEnabled = !!tenant.features.rmf
  const resolvedRmf = rmfEnabled ? resolveRmfProfile(sub, tenant) : null

  // Unlike similarMatches above (deliberately scoped to the viewer), the
  // rationalization gate must see the true cross-bureau cluster regardless of
  // who's approving — a bureau-scoped reviewer approving their half of a
  // cross-bureau duplicate still needs to be blocked even though they can't
  // see the other bureau's submission from their own roll-down view.
  const allSubmissions = getSubmissions()
  const clusters = clusterDuplicates(allSubmissions)
  const cluster = clusterForSubmission(sub, clusters)
  const rationalizationDecision = getRationalization(sub)
  const blockReason = rationalizationBlockReason(sub, clusters, tenant)
  const clusterMembers = cluster
    ? cluster.memberIds
        .map((cid) => allSubmissions.find((s) => s.id === cid))
        .filter((s): s is Submission => !!s && s.id !== sub.id)
    : []
  const clusterSubmissionsForPanel = cluster
    ? cluster.memberIds.map((cid) => allSubmissions.find((s) => s.id === cid)).filter((s): s is Submission => !!s)
    : []
  const leadSubmission = rationalizationDecision?.leadSubmissionId
    ? allSubmissions.find((s) => s.id === rationalizationDecision.leadSubmissionId)
    : undefined

  // Governance-field capture (issue #161) — the OMB 34-field inventory,
  // M-25-21 minimum-practice block, and RMF inputs that issue #160 moved out
  // of idea intake into a vetting-stage checklist item here.
  const governanceApplicable = applicableGovernanceFields(fd)
  const governanceAnswered = governanceApplicable.filter((k) => {
    const v = fd[k] as string | string[] | undefined
    return Array.isArray(v) ? v.length > 0 : !!v
  }).length
  const governanceComplete = governanceApplicable.length > 0 && governanceAnswered === governanceApplicable.length
  const governanceStatusLabel = governanceApplicable.length === 0
    ? "Nothing applicable yet"
    : governanceComplete
      ? "Complete"
      : `${governanceAnswered}/${governanceApplicable.length} fields answered`
  const governanceStatusClass = governanceApplicable.length === 0 || governanceComplete
    ? STATUS_BADGE_CLASS.healthy
    : STATUS_BADGE_CLASS.attention
  const governanceReview = getGovernanceCaptureReview(sub)
  // Display counts for the "All N fields · k drafted by Plumb, j confirmed by
  // the reviewer" sentence (step 4 header, rail, and this tab) — a distinct
  // question from governanceApplicable/governanceComplete above, so it uses
  // its own draft-aware denominator (issue #218).
  const governanceDisplayApplicable = applicableGovernanceFieldsForDisplay(fd, governanceDraft)
  const governanceCounts = governanceFieldCounts(governanceDisplayApplicable, governanceDraft, governanceReview)
  const { draftedByPlumb, confirmedByReviewer } = governanceCounts
  const governanceExamples = (governanceReview?.entries || []).filter((e) => e.rationale).slice(0, 2)

  // Only the rationalization item still needs a running index — it's the
  // sole survivor of the old checklist's dynamic numbering now that RD-6
  // (issue #207) replaced the rest with the guided process below; the
  // governance tab's other items (still shown for decided records) use
  // literal numbers (1 · high-impact, 2 · complete the use case, 3 · RMF).
  // Same numbers the old running counter produced: dispose(1) + highImpact(2)
  // + governance(3) + rmf(4, if present) precede this one.
  const rationalizationIndex = cluster ? (resolvedRmf ? 5 : 4) : null

  // RD-6 (issue #207): "review is a process" — the guided in-review process
  // that replaces this branch's body for a reviewer viewing an undecided
  // record (below). Step applicability/settledness reuses exactly the same
  // values the checklist above reads — no new determinations, no change to
  // canApprove/blockReason/the RMF review logic.
  const reviewSteps = buildReviewSteps({
    hasCluster: !!cluster,
    clusterSettled: !blockReason,
    highImpactSettled: !!fd.highImpact,
    rmfEnabled,
    // FIX-22 (ES2): the risk step also needs the four questions answered; the fields step counts once saved, empty fields or not.
    rmfSettled: tenant.features.cockpitLook ? riskStepSettled(!!resolvedRmf?.review, fd) : !!resolvedRmf?.review,
    governanceSettled: tenant.features.cockpitLook ? fieldsStepSettled({ complete: governanceComplete, saved: !!governanceReview }) : governanceComplete,
    dispositionSettled: status === "needs_info",
  })
  // NL-12 (#313), ES2 only: the first step is picked once and kept. Elsewhere
  // the default tracks the first unsettled step as it changes.
  if (tenant.features.cockpitLook && pinnedStepRef.current === null) pinnedStepRef.current = defaultReviewStep(reviewSteps)
  const currentReviewStepKey = currentStepKey ?? (tenant.features.cockpitLook ? pinnedStepRef.current : null) ?? defaultReviewStep(reviewSteps)
  const navigateToStep = (key: ReviewStepKey) => {
    setForceShowSteps(true)
    setCurrentStepKey(key)
  }
  // Gated on `assisting` alone (mock 09's "the process page mounts before
  // the read resolves") — everything the steps themselves need (cluster,
  // determinations, governance fields) is derived from the record, not from
  // Plumb's advisory read, so there's nothing else to block on. The escape
  // hatch (`forceShowSteps`, wired to "Read the submission" in
  // ReviewProcessLoading and to the rail's step rows) lets a reviewer start
  // working the steps immediately, per "you don't have to wait."
  // F7-4 (#347), ES2: the wait ends only when both calls have finished or failed
  // (or taken too long), and "Read the submission" does not end it: the screen
  // is already live, so that button takes the reviewer to the submission.
  const plumbCallsPending = (assisting || governanceDraft === null) && !waitedTooLong
  const awaitingPlumb = isReviewer && !decided && (tenant.features.cockpitLook ? plumbCallsPending : assisting && !forceShowSteps)
  const showReadFailed = tenant.features.cockpitLook && !awaitingPlumb && (readFailed || (waitedTooLong && (assisting || governanceDraft === null)))
  const readSubmission = () => document.getElementById("review-submission")?.scrollIntoView({ behavior: "smooth", block: "start" })

  const postComment = async (nextStatus?: Parameters<typeof setSubmissionStatus>[1]) => {
    if (!comment.trim()) return
    setBusy(true)
    await addSubmissionComment(
      sub.id,
      {
        id: newCommentId(),
        authorName: session?.name || "You",
        authorRole: (role as "submitter" | "reviewer" | "admin"),
        body: comment.trim(),
        createdAt: new Date().toISOString(),
      },
      nextStatus,
    )
    setComment("")
    await reload()
    setBusy(false)
  }

  // FIX-23 (ES2): a reviewer does not decide the idea they sent. An admin can.
  const ownIdea = tenant.features.cockpitLook === true && isOwnIdea(sub, { role, email: session?.email })

  const setStatus = async (next: Parameters<typeof setSubmissionStatus>[1]) => {
    if (ownIdea && (next === "approved" || next === "rejected")) return
    // Defense-in-depth: the Approve button is already disabled while blocked,
    // but re-check here so no other caller of setStatus can bypass the gate.
    if (next === "approved" && blockReason) return
    // FIX-20 (ES2): nor before the risk review is answered.
    if (next === "approved" && tenant.features.cockpitLook && missingBeforeApproval(reviewSteps)) return
    setBusy(true)
    // FIX-17: text typed in the feedback box before Approve or Reject is kept as the reason.
    if ((next === "approved" || next === "rejected") && (role === "reviewer" || role === "admin")) {
      const saved = await saveDecisionReason(
        comment,
        (c) => addSubmissionComment(sub.id, c),
        { name: session?.name || "You", role },
        newCommentId,
      )
      if (saved) setComment("")
    }
    if ((next === "approved" || next === "rejected") && tenantHasBureauTier()) {
      // Record the bureau sign-off in the same patch as the status flip (see
      // lib/bureauSignoff.ts) — "each bureau signs its own" now leaves a record
      // of who and when instead of just moving the status.
      await patchSubmissionFormData(sub.id, {
        reviewStatus: next,
        ...buildBureauSignoffPatch(sub, next, {
          signedOffByName: session?.name || session?.email || "Reviewer",
          signedOffByEmail: session?.email || "",
          signedOffAt: new Date().toISOString(),
        }),
      })
    } else {
      await setSubmissionStatus(sub.id, next)
    }
    // Sync an approved use case out to the agency system of record / AI use
    // case inventory (lib/systemConnector.ts) — a no-op on tenants/deployments
    // with no connector configured, see lib/adapters/aiHub/aiHubConnector.ts.
    if (next === "approved") {
      await pushApprovedSubmission(sub)
    }
    await reload()
    setBusy(false)
  }

  const setDepartmentApproval = async (decision: SignoffDecision) => {
    setBusy(true)
    await patchSubmissionFormData(
      sub.id,
      buildDepartmentApprovalPatch(decision, {
        byName: session?.name || session?.email || "Department admin",
        byEmail: session?.email || "",
        at: new Date().toISOString(),
      }),
    )
    await reload()
    setBusy(false)
  }

  const setHighImpact = async (next: "high_impact" | "presumed_not_high_impact" | "not_high_impact") => {
    setBusy(true)
    await patchSubmissionFormData(sub.id, { highImpact: next })
    await reload()
    setBusy(false)
  }

  // F7-3 (#346), ES2 only: the step screen saves the answer and, when it differs from Plumb's, the reason.
  const saveHighImpactAnswer = async (next: "high_impact" | "presumed_not_high_impact" | "not_high_impact", reason?: string): Promise<boolean> => {
    setBusy(true)
    try {
      const ok = await patchSubmissionFormData(sub.id, { highImpact: next, ...(reason ? { highImpactReview: { reason } } : {}) })
      await reload()
      return ok
    } finally {
      setBusy(false)
    }
  }

  // FIX-22: `level` is null when only the four risk questions changed; `risk` is saved with the answer.
  const saveRmfAnswer = async (level: RmfRiskLevel | null, reason?: string, risk?: Record<string, string>): Promise<boolean> => {
    if (!resolvedRmf) return false
    setBusy(true)
    try {
      const who = { byName: session?.name || session?.email || "Reviewer", byEmail: session?.email || "", at: new Date().toISOString() }
      const answerPatch =
        level === null
          ? {}
          : level === resolvedRmf.profile.overall
            ? buildRmfProfileReviewPatch("confirmed", resolvedRmf.profile, { ...who, notes: reason })
            : buildRmfProfileReviewPatch("overridden", resolvedRmf.profile, { ...who, overriddenOverall: level, notes: reason })
      const ok = await patchSubmissionFormData(sub.id, { ...answerPatch, ...(risk ?? {}) })
      await reload()
      return ok
    } finally {
      setBusy(false)
    }
  }

  const confirmRmfProfile = async () => {
    if (!resolvedRmf) return
    setBusy(true)
    await patchSubmissionFormData(
      sub.id,
      buildRmfProfileReviewPatch("confirmed", resolvedRmf.profile, {
        byName: session?.name || session?.email || "Reviewer",
        byEmail: session?.email || "",
        at: new Date().toISOString(),
      }),
    )
    setRmfOverriding(false)
    await reload()
    setBusy(false)
  }

  const overrideRmfProfile = async (overriddenOverall: RmfRiskLevel) => {
    if (!resolvedRmf) return
    setBusy(true)
    await patchSubmissionFormData(
      sub.id,
      buildRmfProfileReviewPatch("overridden", resolvedRmf.profile, {
        byName: session?.name || session?.email || "Reviewer",
        byEmail: session?.email || "",
        at: new Date().toISOString(),
        overriddenOverall,
        notes: rmfOverrideNote.trim() || undefined,
      }),
    )
    setRmfOverriding(false)
    setRmfOverrideNote("")
    await reload()
    setBusy(false)
  }

  const rmfStatusLabel = resolvedRmf
    ? resolvedRmf.review
      ? resolvedRmf.review.decision === "overridden"
        ? "Overridden"
        : "Confirmed"
      : "Proposed — awaiting reviewer"
    : ""
  const rmfStatusClass = resolvedRmf ? (resolvedRmf.review ? STATUS_BADGE_CLASS.healthy : STATUS_BADGE_CLASS.attention) : ""

  const rationalizationStatusLabel = blockReason
    ? tenantCopy(tenant).pendingDecisionLabel
    : rationalizationDecision?.decision === "consolidated"
      ? "Consolidated"
      : "Keep separate"
  const rationalizationStatusClass = blockReason ? STATUS_BADGE_CLASS.attention : STATUS_BADGE_CLASS.healthy

  // Header/rail (issue #206) — decision attribution + reversibility. The
  // decision and the bureau sign-off are the same recorded action (setStatus
  // above patches both together for bureau-tier tenants), so they share one
  // "by/when" source. Tenants without a bureau tier never record who decided
  // or when at all — the header/rail fall back to omitting that clause
  // rather than fabricating a name or a date.
  const decision: "approved" | "rejected" | undefined = decided ? (status as "approved" | "rejected") : undefined
  const signedOff = showBureauTier ? bureauSignoff : undefined
  const decidedAt = signedOff?.signedOffAt
  const decidedByName = signedOff?.signedOffByName
  const deciderOffice = deciderOfficeId(signedOff, getCachedUsers())
  const decidedByUnitShort = deciderOffice ? shortBusinessUnitLabel(deciderOffice) : undefined
  const reasonText = decided ? decisionReasonText(sub, decidedAt) : ""
  // NL-13 (#314), ES2: on a decided record the reason shows once, in the decision
  // card, so the conversation lists the other messages only.
  const reasonComment = tenant.features.cockpitLook && decided ? decisionReasonComment(sub, decidedAt) : undefined
  const conversationComments = reasonComment ? comments.filter((c) => c.id !== reasonComment.id) : comments
  const noMessagesText = reasonComment ? tenantCopy(tenant).noOtherMessages : "No messages yet."
  const locked = isDecisionLocked({ ...(fd as Record<string, unknown>), reviewStatus: status }, tenantHasBureauTier())
  const reversibilityText = signedOff
    ? `Signed off ${formatKeystoneDate(signedOff.signedOffAt)}; contact the office to reopen.`
    : locked
      ? "This decision is final; contact the office to reopen."
      : `Reversible until ${tiers.unit.toLowerCase()} sign-off.`
  const showDispositionButtons = !locked
  const activity = buildActivity(sub)

  // NL-6 (#287): ES2 only. The same values the page already shows, regrouped.
  const cockpit = !!tenant.features.cockpitLook
  // FIX-47 (ES2): Back goes to the section the record was opened from; other sites keep My work.
  const backHref = cockpit && typeof window !== "undefined" ? lastSection() : "/home"
  const keyFacts: KeyFact[] = [
    ...buildRiskFacts(sub, tenant, resolvedRmf),
    { label: "Status", value: statusLabel(status), tag: true, tone: status === "in_review" ? "attention" : status === "needs_info" ? "alert" : "neutral" },
    { label: "Office", value: businessUnitLabel(getBusinessUnit(sub)) },
    { label: "Owner", value: getAssigneeName(sub) || fd.submitterName || "Anonymous" },
    { label: "Submitted", value: formatKeystoneDate(sub.submittedAt) },
  ]
  // MOCK-3 (#440): a reviewer in the ES2 step screen reads "REVIEW · place · STEP n OF m" in the band, with the step's question as the title.
  const stepScreen = cockpit && isReviewer && !decided && reviewerDecidesEnabled(tenant)
  const stepCopy = tenantCopy(tenant)
  const stepQuestions: Record<ReviewStepKey, string> = {
    cluster: stepCopy.stepTitleCluster,
    high_impact: stepCopy.stepTitleHighImpact,
    rmf: stepCopy.stepTitleRmf,
    governance: stepCopy.stepTitleFields,
    disposition: stepCopy.stepTitleDecide,
  }
  const currentStep = reviewSteps.find((st) => st.key === currentReviewStepKey) ?? reviewSteps[0]
  const riskOnlyFacts = keyFacts.filter((f) => f.label === stepCopy.recordFactRiskLevel || f.label === stepCopy.recordFactRiskReview)
  const cockpitBand = cockpit ? (
    <>
      <RecordBandContent
        placeLabel={recordPlaceShortLabel(getBusinessUnit(sub), getOffice(sub))}
        status={status}
        title={stepScreen && currentStep ? stepQuestions[currentStep.key] : fd.useCaseTitle || "Untitled idea"}
        justSubmitted={isJustSubmitted(sub.submittedAt)}
        step={stepScreen && currentStep ? { label: stepCopy.stepEyebrow, of: stepCopy.stepOf.replace("{n}", String(currentStep.index)).replace("{m}", String(reviewSteps.length)) } : undefined}
      />
      <KeyFacts facts={stepScreen ? riskOnlyFacts : keyFacts} />
    </>
  ) : null

  // NL-7 (#288): the decided record on ES2. Same values the ReviewerHeader and
  // the locked line show today; a fact the record does not have is left out.
  const copy = tenantCopy(tenant)
  const daysToDecision = timeToDecision(sub)
  const decidedRisk = decidedRiskFact(sub, tenant)
  const decidedFacts: KeyFact[] = decision
    ? buildDecidedFacts({
        copy,
        decision,
        decidedByName,
        decidedByUnitShort,
        // FIX-19: the report's own level and reason for this idea (ES2 only).
        risk: decidedRisk,
        decidedAtText: decidedAt ? formatKeystoneDate(decidedAt) : undefined,
        daysText: decidedAt && daysToDecision !== undefined && tenant.features.timeToDecision ? formatDays(daysToDecision) : undefined,
        locked,
        reversibilityText,
      })
    : []
  // FIX-31 (ES2): on a cleared idea that has a next step, the Next step panel sits right under the header and the decision panel follows it.
  const nextStepNode = (
    <NextStepSection
      submission={sub}
      viewer={{ role, email: session?.email, name: session?.name }}
      people={getCachedUsers().map((u) => personFromUser(u, tenant))}
    />
  )
  const nextStepFirst = cockpit && decided && tenant.features.investmentBoard === true && trackOf(sub) !== null && trackOf(sub) !== "to_decide"
  const decidedBand = cockpit && decided ? (
    <>
      <RecordBandContent
        placeLabel={recordPlaceShortLabel(getBusinessUnit(sub), getOffice(sub))}
        status={status}
        statusLabel={copy.decisionEyebrow}
        title={fd.useCaseTitle || "Untitled idea"}
      />
      {nextStepFirst ? nextStepNode : null}
      <DecisionBlock title={copy.decisionBlockTitle} decision={decision!} facts={decidedFacts} />
    </>
  ) : null

  const complianceItems: ComplianceGridItem[] = [
    {
      eyebrow: `${tiers.department} reporting mode`,
      value: consolidation.status === "Individual"
        ? "Individual use case"
        : `Consolidated${consolidation.categoryLabel ? ` · ${consolidation.categoryLabel}` : ""}`,
    },
    {
      eyebrow: tenantCopy(tenant).inventoryCheckEyebrow,
      value: reportabilityLabels(tenant)[reportability.status],
    },
    ...(resolvedRmf
      ? [{
          eyebrow: "NIST AI RMF",
          value: resolvedRmf.review ? rmfStatusLabel : `${RMF_OVERALL_LABELS[resolvedRmf.effectiveOverall]} · proposed`,
        }]
      : []),
    // NL-13 (#314), ES2: "N with similar wording" with a hover line, and no line
    // at all when the record is not in a duplicate cluster.
    ...(cockpit && !cluster
      ? []
      : [{
          eyebrow: "Similar use cases",
          value: similarMatches.length > 0
            ? tenantCopy(tenant).similarWordingLabel.replace("{count}", String(similarMatches.length))
            : "None on record",
          onClick: similarMatches.length > 0 ? () => setComplianceOpen(true) : undefined,
          hint: cockpit ? tenantCopy(tenant).similarWordingHint : undefined,
        }]),
  ]

  // FIX-28 (ES2): an idea combined into another is read only: the call, the link and the idea as sent. No review.
  const fdAny = fd as unknown as Record<string, any>
  const reloadSub = async () => {
    await refetchSubmissions()
    setSub(getSubmissions().find((s) => s.id === id) || null)
  }
  if (cockpit && status === "combined" && fdAny.combinedInto) {
    return (
      <div className="flex min-w-0 flex-col gap-[18px]">
        <Link href={backHref} className="text-sm text-uspto-blue-primary hover:underline"><ArrowLeft className="w-4 h-4 inline mr-1" />Back</Link>
        <RecordBandContent placeLabel={recordPlaceShortLabel(getBusinessUnit(sub), getOffice(sub))} status={status} title={fd.useCaseTitle || "Untitled idea"} />
        <MemberCombinedRecord sub={sub} />
        <div className="flex flex-col gap-2 border border-[var(--ks-limestone-dark)] bg-white p-5 text-[14px]">
          <p className="m-0 font-semibold">{String(fd.useCaseDescription || "")}</p>
          {[fd.coreProblem, fd.targetUserSummary, fd.trainingDataDescription, fd.userValueSummary].filter(Boolean).map((t) => <p key={String(t)} className="m-0">{String(t)}</p>)}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-stretch gap-[18px] lg:flex-row lg:items-start">
      <div className={cn(stepScreen ? "" : PRIMARY_COLUMN_CLASS, "min-w-0 flex-1 space-y-[18px]")}>
        <Link href={backHref} className="text-sm text-uspto-blue-primary hover:underline"><ArrowLeft className="w-4 h-4 inline mr-1" />Back</Link>

        {cockpit && !decided ? cockpitBand : null}
        {decidedBand}
        {/* FIX-28 (ES2): what an overlap decision adds to a record. */}
        {cockpit && fdAny.combinedFrom ? <CombinedIdeaPanels sub={sub} onChanged={reloadSub} memberStatus={() => ""} /> : null}
        {cockpit && fdAny.linkedIdeas ? <LinkedIdeasPanel sub={sub} /> : null}

        {/* IB-4: renders only where features.investmentBoard is on (ES2) and the idea is approved. */}
        {nextStepFirst ? null : nextStepNode}

        {isReviewer && !decided ? (
          awaitingPlumb && !cockpit ? (
            <ReviewProcessLoading
              submissionId={sub.id}
              submittedAt={sub.submittedAt}
              totalSteps={reviewSteps.length}
              reviewerName={session?.name || "Reviewer"}
              assistantName={tenant.assistantName}
              governanceDone={governanceDraft !== null}
              recommendationDone={!assisting}
              onSkipToSteps={() => setForceShowSteps(true)}
            />
          ) : (
            <ReviewProcess
              submission={sub}
              tenant={tenant}
              status={status}
              reviewerName={session?.name || "Reviewer"}
              busy={busy}
              setBusy={setBusy}
              assistantName={tenant.assistantName}
              steps={reviewSteps}
              currentStepKey={currentReviewStepKey}
              onNavigateStep={navigateToStep}
              reading={awaitingPlumb}
              governanceDone={governanceDraft !== null}
              recommendationDone={!assisting}
              readFailed={showReadFailed}
              onSkipToSteps={tenant.features.cockpitLook ? readSubmission : () => setForceShowSteps(true)}
              cluster={cluster}
              clusterAllMembers={clusterSubmissionsForPanel}
              rationalizationDecision={rationalizationDecision}
              onClusterDecided={reload}
              fd={fd}
              highImpactRec={highImpactRec}
              onSetHighImpact={setHighImpact}
              resolvedRmf={resolvedRmf}
              rmfOverriding={rmfOverriding}
              setRmfOverriding={setRmfOverriding}
              rmfOverrideNote={rmfOverrideNote}
              setRmfOverrideNote={setRmfOverrideNote}
              onConfirmRmf={confirmRmfProfile}
              onOverrideRmf={overrideRmfProfile}
              onSaveHighImpactAnswer={saveHighImpactAnswer}
              onSaveRmfAnswer={saveRmfAnswer}
              governanceApplicableCount={governanceDisplayApplicable.length}
              draftedByPlumb={draftedByPlumb}
              confirmedByReviewer={confirmedByReviewer}
              byName={session?.name || session?.email || "Reviewer"}
              byEmail={session?.email || ""}
              onGovernanceSaved={reload}
              governanceDraft={governanceDraft}
              blockReason={blockReason}
              ownIdea={ownIdea}
              onApprove={() => setStatus("approved")}
              onRequestInfo={() => document.getElementById("comment-box")?.focus()}
              onReject={() => setStatus("rejected")}
              comment={comment}
              onCommentChange={setComment}
              onSend={() => postComment("needs_info")}
              sendDisabled={busy || !comment.trim()}
              onDraftWithPlumb={() => assist?.draftRequestInfo && setComment(assist.draftRequestInfo)}
              draftDisabled={busy || assisting}
            />
          )
        ) : (
          <>
        {cockpit ? null : <ReviewerHeader
          slugTail={uniqueSlugTail(sub.id)}
          lifecycleStage={getLifecycleStage(sub)}
          title={fd.useCaseTitle || "Untitled idea"}
          unitLabel={businessUnitLabel(getBusinessUnit(sub))}
          submitterName={fd.submitterName || "Anonymous"}
          submittedAt={sub.submittedAt}
          status={status}
          decision={decision}
          decidedAt={decidedAt}
          decidedByName={decidedByName}
          decidedByUnitShort={decidedByUnitShort}
          daysToDecision={timeToDecision(sub)}
        />}

        {showBureauTier && deptTierEnabled && isDeptViewer && bureauSignoff && (
          <div className={cn("rounded-lg border border-l-4 bg-card p-4 space-y-2", departmentApproval ? "border-l-healthy" : "border-l-attention")}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-muted-foreground" />
              <span className="font-medium text-sm">{tiers.department} final approval</span>
              <Badge
                variant="outline"
                className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", departmentApproval ? STATUS_BADGE_CLASS.healthy : STATUS_BADGE_CLASS.attention)}
              >
                {departmentApproval
                  ? departmentApproval.decision === "approved"
                    ? "Confirmed"
                    : "Confirmed rejection"
                  : `Awaiting ${tiers.department.toLowerCase()} confirmation`}
              </Badge>
            </div>
            {departmentApproval ? (
              <p className="text-sm text-muted-foreground">
                {departmentApproval.decision === "approved" ? "Approved" : "Rejected"} by {departmentApproval.byName} on {formatKeystoneDate(departmentApproval.at)}.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={busy} onClick={() => setDepartmentApproval("approved")}>
                  <Check className="w-3.5 h-3.5 mr-1.5" />Confirm department approval
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setDepartmentApproval("rejected")}>
                  <X className="w-3.5 h-3.5 mr-1.5" />Confirm department rejection
                </Button>
              </div>
            )}
          </div>
        )}

        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList className={cockpit && !decided ? COCKPIT_TABS_LIST_CLASS : TABS_LIST_CLASS}>
            <TabsTrigger value="decision" className={cockpit && !decided ? COCKPIT_TAB_TRIGGER_CLASS : TAB_TRIGGER_CLASS}>{decided ? "The decision" : "Review"}</TabsTrigger>
            <TabsTrigger value="governance" className={cockpit && !decided ? COCKPIT_TAB_TRIGGER_CLASS : TAB_TRIGGER_CLASS}>{cockpit && decided ? copy.tabRecordDecided : "Governance record"}</TabsTrigger>
            <TabsTrigger value="conversation" className={cockpit && !decided ? COCKPIT_TAB_TRIGGER_CLASS : TAB_TRIGGER_CLASS}>
              {cockpit && decided ? "Conversation" : <>Conversation <span className="ml-1 font-mono text-[11px] text-muted-foreground">({conversationComments.length})</span></>}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="decision" className="space-y-[18px] pt-[18px]">
            {decided ? (
              <DecisionTab
                reasonText={reasonText}
                decision={decision!}
                status={status}
                busy={busy}
                onApprove={() => setStatus("approved")}
                onReject={() => setStatus("rejected")}
                onRequestInfo={() => document.getElementById("comment-box")?.focus()}
                reversibilityText={reversibilityText}
                showDispositionButtons={showDispositionButtons}
                assistantName={tenant.assistantName}
                assisting={assisting}
                assist={assist}
                assistSavedAt={assistSavedAt}
                onProduceRead={produceRead}
                comments={cockpit ? conversationComments : comments}
                submitterFirstName={(fd.submitterName || "the submitter").split(" ")[0]}
                onSeeAllConversation={() => changeTab("conversation")}
                cockpit={cockpit}
              />
            ) : (
              // Undecided ("in review") records keep today's whole page —
              // Zone 1 recommendation, the full decision checklist, the
              // compliance collapsible, the submission recap, and the
              // conversation thread — unchanged, just relabeled "Review" and
              // moved under this tab (issue #206 section 8: RD-6 replaces
              // this body with the guided in-review process; until then
              // nothing here is lost or duplicative-by-omission).
              <>
                {/* This branch only ever renders for a submitter viewing their own undecided submission — a reviewer takes the `isReviewer && !decided` branch above (RD-6, issue #207's guided process) instead, so nothing reviewer-only belongs here. */}
                <div className="rounded-lg border bg-card p-4 space-y-3">
                  {cockpit ? <SectionTitle title="Submission" /> : <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Submission</div>}
                  {([
                    [
                      `Affected ${tenant.tierLabels.unitPlural}`,
                      (fd.affectedBusinessUnits || [])
                        .map((v) => optionLabel(tenant, v, ["affectedSystems"]))
                        .join(", "),
                    ],
                    [
                      "Client sponsor",
                      fd.sponsorName ? `${fd.sponsorName}${fd.sponsorRole ? ` (${fd.sponsorRole})` : ""}` : "",
                    ],
                    ["Internal or external", fd.deliveryAudience === "internal" ? "Internal" : fd.deliveryAudience === "external" ? "External" : ""],
                    ["Problem", fd.problemDefinition || fd.coreProblem],
                    ["Proposed solution", fd.solutionSummary || fd.proposedSolution],
                    ["Business value", fd.businessValueSummary || fd.businessValue],
                    ["Strategic alignment", fd.alignmentSummary || fd.relevantOkrs],
                    ["Success metrics", fd.metricsSummary || fd.successMetrics],
                    ["Executive summary", fd.executiveSummary],
                  ] as [string, string][]).filter(([, v]) => v && v.trim()).map(([label, v]) => (
                    <div key={label}>
                      <div className="text-sm font-medium">{label}</div>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{v}</p>
                    </div>
                  ))}
                  <SimilarWorkAtIntake formData={fd} tenant={tenant} />
                </div>

                <div className="rounded-lg border bg-card p-4 space-y-3">
                  {cockpit ? <SectionTitle title="Conversation with submitter" /> : <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Conversation with submitter</div>}
                  {conversationComments.length === 0 && <p className="text-sm text-muted-foreground">{noMessagesText}</p>}
                  {conversationComments.map((c) => (
                    <div key={c.id} className="flex gap-2">
                      <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[13px] font-medium flex-shrink-0">
                        {(c.authorName || "?").split(" ").map((p) => p[0]).slice(0, 2).join("")}
                      </div>
                      <div>
                        <div className="text-sm"><span className="font-medium">{c.authorName}</span> <span className="text-xs text-muted-foreground capitalize">· {c.authorRole} · {formatKeystoneDate(c.createdAt)}</span></div>
                        <div className="text-sm text-muted-foreground">{c.body}</div>
                      </div>
                    </div>
                  ))}

                  <div className="pt-2 border-t space-y-2">
                    <Textarea
                      id="comment-box"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={isReviewer ? "Write feedback to the submitter…" : "Reply to the reviewer…"}
                      rows={2}
                    />
                    {isReviewer && tenantCopy(tenant).rvReasonHint && <p className="text-xs text-muted-foreground">{tenantCopy(tenant).rvReasonHint}</p>}
                    <div className="flex items-center gap-2">
                      {isReviewer ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy || assisting}
                            onClick={() => assist?.draftRequestInfo && setComment(assist.draftRequestInfo)}
                          >
                            <PlumbMark className="w-3.5 h-3.5 mr-1.5" />Draft with {tenant.assistantName}
                          </Button>
                          <Button size="sm" disabled={busy || !comment.trim()} onClick={() => postComment("needs_info")}>
                            Send &amp; request info
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" disabled={busy || !comment.trim()} onClick={() => postComment(status === "needs_info" ? "submitted" : undefined)}>
                          {status === "needs_info" ? "Reply & resubmit" : "Reply"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="governance" className="space-y-[18px] pt-[18px]">
            {isReviewer && (
              <div className="space-y-[18px]">
                {decided ? (
              <LockedGovernanceChecklist
                  decision={decision!}
                  highImpact={fd.highImpact}
                  fieldsSentence={governanceFieldCountsSentence(governanceCounts, tenant.assistantName, true)}
                assistantName={tenant.assistantName}
                examples={governanceExamples.map((e) => ({
                  key: e.field,
                  label: FIELD_REGISTRY_BY_KEY[e.field]?.label || e.field,
                  value: governanceFieldValueLabel(e.field, e.proposedValue),
                  rationale: e.rationale || "",
                }))}
                  resolvedRmf={resolvedRmf ? (tenant.features.cockpitLook ? withConfirmedRiskOverall(resolvedRmf, fd) : resolvedRmf) : undefined}
                  cockpit={cockpit}
                  notConfirmedLabel={decision === "approved" ? tenantCopy(tenant).rmfNotConfirmedApproved : tenantCopy(tenant).rmfNotConfirmedRejected}
                />
                ) : (
                <div className="space-y-3 rounded-lg border border-border-subtle bg-card p-5">
                  <div className="font-heading text-[18px] font-bold text-foreground">Decision checklist</div>

                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="ks-microlabel"><GlossaryTerm term="highImpactDetermination">1 · High-impact determination</GlossaryTerm></span>
                      {fd.highImpact && <span className="ks-microlabel text-healthy-foreground">Settled</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Recommended:</span>
                      <Badge
                        variant="outline"
                        className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", highImpactRec.recommendation === "yes" ? STATUS_BADGE_CLASS.alert : STATUS_BADGE_CLASS.neutral)}
                      >
                        {highImpactRec.recommendation === "yes" ? "High-impact" : "Not high-impact"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-sm text-muted-foreground">Reviewer determination:</span>
                      <Button size="sm" variant={fd.highImpact === "high_impact" ? "default" : "outline"} disabled={busy} onClick={() => setHighImpact("high_impact")}>
                        High-impact
                      </Button>
                      <Button size="sm" variant={fd.highImpact === "presumed_not_high_impact" ? "default" : "outline"} disabled={busy} onClick={() => setHighImpact("presumed_not_high_impact")}>
                        Presumed, but not high-impact
                      </Button>
                      <Button size="sm" variant={fd.highImpact === "not_high_impact" ? "default" : "outline"} disabled={busy} onClick={() => setHighImpact("not_high_impact")}>
                        Not high-impact
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 border-t border-border-default pt-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="ks-microlabel">2 · Complete the use case</span>
                      <button type="button" className="text-[13px] font-semibold text-primary hover:underline" onClick={() => setGovernanceExpanded((v) => !v)}>
                        All {governanceDisplayApplicable.length} fields
                      </button>
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      {governanceFieldCountsSentence(governanceCounts, tenant.assistantName, true)}
                      {governanceExamples.length > 0 ? " Two examples:" : ""}
                    </p>
                    {governanceExamples.map((entry) => (
                      <div key={entry.field} className="flex flex-col gap-1 border-t border-border-subtle py-2.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[13.5px] font-semibold text-foreground">{FIELD_REGISTRY_BY_KEY[entry.field]?.label || entry.field}</span>
                          <span className="ks-microlabel text-foreground-faint">{tenant.assistantName} proposes</span>
                        </div>
                        <div className="text-[14px] text-foreground">{governanceFieldValueLabel(entry.field, entry.proposedValue)}</div>
                        <div className="text-[12.5px] text-muted-foreground">{entry.rationale}</div>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="flex items-center gap-1 self-start text-[13px] font-semibold text-primary hover:underline"
                      aria-expanded={governanceExpanded}
                      onClick={() => setGovernanceExpanded((v) => !v)}
                    >
                      {governanceExpanded ? "Hide fields" : "Expand all fields"}
                      <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", governanceExpanded && "rotate-180")} aria-hidden="true" />
                    </button>
                    {governanceExpanded && (
                      <div className="border-t border-border-subtle pt-3">
                        <GovernanceCapturePanel
                          submission={sub}
                          assistantName={tenant.assistantName}
                          byName={session?.name || session?.email || "Reviewer"}
                          byEmail={session?.email || ""}
                          busy={busy}
                          setBusy={setBusy}
                          onSaved={reload}
                          initialDraft={subDecided ? undefined : governanceDraft}
                        />
                      </div>
                    )}
                  </div>

                  {resolvedRmf && (
                    <div className="flex flex-col gap-2.5 border-t border-border-default pt-4">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="ks-microlabel"><GlossaryTerm term="nistAiRmf">3 · NIST AI RMF</GlossaryTerm></span>
                        <span className={cn("ks-microlabel", resolvedRmf.review ? "text-healthy-foreground" : "text-attention-foreground")}>{rmfStatusLabel}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", rmfBadgeClass(resolvedRmf.effectiveOverall))} title={resolvedRmf.profile.rationale}>
                          {RMF_OVERALL_LABELS[resolvedRmf.effectiveOverall]}
                        </Badge>
                        {resolvedRmf.isProposal && (
                          <Badge variant="outline" className="font-mono text-[10px] uppercase tracking-[0.06em] bg-muted text-muted-foreground">proposed · awaiting reviewer</Badge>
                        )}
                      </div>
                      {resolvedRmf.review && (
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {resolvedRmf.review.decision === "overridden"
                            ? `Overridden to "${RMF_OVERALL_LABELS[resolvedRmf.review.overriddenOverall || resolvedRmf.review.proposedOverall]}" (proposed "${RMF_OVERALL_LABELS[resolvedRmf.review.proposedOverall]}")`
                            : "Confirmed as proposed"}
                          {" "}by {resolvedRmf.review.byName}, {formatKeystoneDate(resolvedRmf.review.at)}
                          {resolvedRmf.review.notes ? ` — "${resolvedRmf.review.notes}"` : ""}
                        </p>
                      )}
                      {!rmfOverriding ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-sm text-muted-foreground">
                            {resolvedRmf.review ? "Reviewer decision:" : "Proposed, confirm or override:"}
                          </span>
                          <Button size="sm" disabled={busy} onClick={confirmRmfProfile}>
                            <Check className="w-3.5 h-3.5 mr-1.5" />Confirm
                          </Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => setRmfOverriding(true)}>
                            Override
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <span className="text-sm text-muted-foreground">Set the overall RMF level:</span>
                          <div className="flex flex-wrap gap-2">
                            {(Object.keys(RMF_OVERALL_LABELS) as RmfRiskLevel[]).map((level) => (
                              <Button key={level} size="sm" variant="outline" disabled={busy} onClick={() => overrideRmfProfile(level)}>
                                {RMF_OVERALL_LABELS[level]}
                              </Button>
                            ))}
                          </div>
                          <Textarea
                            value={rmfOverrideNote}
                            onChange={(e) => setRmfOverrideNote(e.target.value)}
                            placeholder="Reason for override (optional)..."
                            rows={2}
                          />
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRmfOverriding(false)}>
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                )}

                {cluster && rationalizationIndex && (
                  <ChecklistItem
                    ref={rationalizationRef}
                    index={rationalizationIndex}
                    title={
                      <GlossaryTerm term="crossBureauRationalization">
                        Cross-{tiers.unit.toLowerCase()} rationalization
                      </GlossaryTerm>
                    }
                    statusLabel={rationalizationStatusLabel}
                    statusClassName={rationalizationStatusClass}
                    highlighted={highlightedItem === "rationalization"}
                  >
                    <p className="text-sm text-muted-foreground">
                      {blockReason
                        ? `This use case closely matches work filed under another ${tiers.unit.toLowerCase()}.`
                        : rationalizationDecision?.decision === "consolidated"
                          ? `Consolidated into "${leadSubmission?.formData.useCaseTitle || "the lead use case"}" by ${rationalizationDecision.decidedBy} on ${formatKeystoneDate(rationalizationDecision.decidedAt)}.`
                          : `Marked ${tenantCopy(tenant).keepSeparate} by ${rationalizationDecision?.decidedBy}${rationalizationDecision ? ` on ${formatKeystoneDate(rationalizationDecision.decidedAt)}` : ""}.`}
                    </p>
                    <ul className="space-y-1.5">
                      {clusterMembers.map((m) => (
                        <li key={m.id} className="text-sm flex items-center justify-between gap-3">
                          <Link href={`/submissions/${m.id}`} className="text-uspto-blue-primary hover:underline truncate">
                            {m.formData.useCaseTitle || "Untitled idea"}
                          </Link>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">{businessUnitLabel(getBusinessUnit(m))}</span>
                        </li>
                      ))}
                    </ul>
                    {blockReason && !decided && (
                      isDeptViewer ? (
                        <div className="pt-2 border-t">
                          <RationalizationPanel submissions={clusterSubmissionsForPanel} />
                        </div>
                      ) : (
                        <Link
                          href="/home"
                          className="inline-flex items-center gap-1 pt-1 text-sm font-medium text-uspto-blue-primary hover:underline"
                        >
                          Resolve in the Rationalization panel
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )
                    )}
                  </ChecklistItem>
                )}
              </div>
            )}

            <div className="space-y-3 rounded-lg border border-border-subtle bg-card p-5">
              <div className="font-heading text-[18px] font-bold text-foreground">Compliance</div>
              <ComplianceGrid items={complianceItems} />
            </div>

            {/* Zone 3 (pre-tab collapsible details) — kept for the fuller risk-profile/RMF-breakdown/similar-matches reasoning the Compliance card summarizes above; expands from the same "Similar use cases" link. */}
            <Collapsible open={complianceOpen} onOpenChange={setComplianceOpen} className="rounded-lg border bg-card text-card-foreground">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left"
                  aria-expanded={complianceOpen}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <ChevronDown className={cn("h-4 w-4 transition-transform", complianceOpen && "rotate-180")} aria-hidden="true" />
                    Compliance details
                  </span>
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent className="space-y-4 border-t p-4">
                <div className="space-y-2">
                  <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    <GlossaryTerm term="ombReportability">{tenantCopy(tenant).inventoryCheckEyebrow}</GlossaryTerm>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", REPORTABILITY_CLASSES[reportability.status])}>
                      {reportabilityLabels(tenant)[reportability.status]}
                    </Badge>
                    <span className="text-sm text-muted-foreground">{reportability.reason}</span>
                  </div>
                </div>

                <div className="space-y-2 border-t pt-4">
                  <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    <GlossaryTerm term="consolidatedIndividualReporting">{tenant.inventoryShortLabel} reporting mode</GlossaryTerm>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", STATUS_BADGE_CLASS.neutral)}>
                      {consolidation.status}
                    </Badge>
                    {consolidation.categoryLabel && (
                      <Badge variant="outline" className="bg-muted text-muted-foreground">
                        {consolidation.categoryLabel}
                      </Badge>
                    )}
                    <span className="text-sm text-muted-foreground">{consolidation.reason}</span>
                  </div>
                </div>

                <div className="space-y-2 border-t pt-4">
                  <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Risk profile</div>
                  <div className="flex flex-wrap gap-2">
                    <RiskRow ok={fd.involvesSensitiveData !== "yes"} label={fd.involvesSensitiveData === "yes" ? "Uses PII" : "No PII"} />
                    <RiskRow ok={fd.aiModelSourcing === "american_built" || fd.aiModelSourcing === "open_source_us"} label={fd.aiModelSourcing === "foreign" ? "Foreign model" : fd.aiModelSourcing === "unknown" || !fd.aiModelSourcing ? "Sourcing unknown" : "American-built"} />
                    <RiskRow ok={fd.aiHumanReview === "yes"} label={fd.aiHumanReview === "yes" ? "Human review: yes" : "No human review"} />
                    <RiskRow ok={fd.aiDecisionalImpact !== "yes"} label={fd.aiDecisionalImpact === "yes" ? "Decisional AI" : "Non-decisional"} />
                  </div>
                </div>

                {fd.highImpact === "high_impact" && (
                  <div className="space-y-2 border-t pt-4">
                    <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      High-impact risk management
                    </div>
                    {fd.aiImpactAssessment && (
                      <div>
                        <div className="text-sm font-medium">AI impact assessment</div>
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{fd.aiImpactAssessment}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <RiskRow ok={fd.preDeploymentTesting === "yes"} label={`Pre-deployment testing: ${fd.preDeploymentTesting || "not set"}`} />
                      <RiskRow ok={fd.ongoingMonitoringPlan === "yes"} label={`Ongoing monitoring: ${fd.ongoingMonitoringPlan || "not set"}`} />
                      <RiskRow ok={fd.humanOversightAppeal === "yes"} label={`Appeal process: ${fd.humanOversightAppeal || "not set"}`} />
                    </div>
                  </div>
                )}

                {!isReviewer && (
                  <div className="space-y-2 border-t pt-4">
                    <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      <GlossaryTerm term="highImpactDetermination">High-impact determination</GlossaryTerm>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground">Recommended:</span>
                      <Badge
                        variant="outline"
                        className={cn(
                          "font-mono text-[10px] uppercase tracking-[0.06em]",
                          highImpactRec.recommendation === "yes" ? STATUS_BADGE_CLASS.alert : STATUS_BADGE_CLASS.neutral,
                        )}
                      >
                        {highImpactRec.recommendation === "yes" ? "High-impact" : "Not high-impact"}
                      </Badge>
                    </div>
                    <ul className="text-sm text-muted-foreground list-disc pl-4 space-y-1">
                      {highImpactRec.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                      <span className="text-sm text-muted-foreground">Reviewer determination:</span>
                      <Badge variant="outline">{HIGH_IMPACT_BADGE_LABELS[fd.highImpact] || "Not yet set"}</Badge>
                    </div>
                  </div>
                )}

                {resolvedRmf && (
                  <div className="space-y-2 border-t pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                        <GlossaryTerm term="nistAiRmf">NIST AI RMF</GlossaryTerm> breakdown
                      </div>
                      <GlossaryTerm term="coveredPartialGap" className="text-[13px] text-muted-foreground">
                        covered / partial / gap
                      </GlossaryTerm>
                    </div>
                    <div className="space-y-2">
                      {RMF_FUNCTION_ORDER.map((key) => {
                        const result = resolvedRmf.profile.functions[key]
                        return (
                          <div key={key} className="flex flex-wrap items-start gap-2">
                            <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-[0.06em]", rmfFunctionStatusBadgeClass(result.status))}>
                              {RMF_FUNCTION_LABELS[key]}: {RMF_FUNCTION_STATUS_LABELS[result.status]}
                            </Badge>
                            <ul className="text-sm text-muted-foreground list-disc pl-4 space-y-0.5">
                              {result.reasons.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {isReviewer && similarMatches.length > 0 && (
                  <div className="space-y-2 border-t pt-4">
                    <div className="flex items-center gap-2">
                      <Copy className="w-4 h-4 text-attention-foreground" />
                      <span className="font-medium text-sm">Similar use cases</span>
                      <GlossaryTerm term="tokenOverlapMatch" className="text-[13px] text-muted-foreground">
                        token-overlap match
                      </GlossaryTerm>
                    </div>
                    <ul className="space-y-1.5">
                      {similarMatches.map((m) => (
                        <li key={m.submission.id} className="text-sm flex items-center justify-between gap-3">
                          <Link
                            href={`/submissions/${m.submission.id}`}
                            className="text-uspto-blue-primary hover:underline truncate"
                          >
                            {m.submission.formData.useCaseTitle || "Untitled idea"}
                          </Link>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {businessUnitLabel(m.bureau)} · {Math.round(m.score * 100)}% match
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          </TabsContent>

          <TabsContent value="conversation" className="space-y-[18px] pt-[18px]">
            <div className="rounded-lg border bg-card p-4 space-y-3">
              <div className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Conversation with submitter</div>
              {conversationComments.length === 0 && <p className="text-sm text-muted-foreground">{noMessagesText}</p>}
              {conversationComments.map((c) => (
                <div key={c.id} className="flex gap-2">
                  <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[13px] font-medium flex-shrink-0">
                    {(c.authorName || "?").split(" ").map((p) => p[0]).slice(0, 2).join("")}
                  </div>
                  <div>
                    <div className="text-sm"><span className="font-medium">{c.authorName}</span> <span className="text-xs text-muted-foreground capitalize">· {c.authorRole} · {formatKeystoneDate(c.createdAt)}</span></div>
                    <div className="text-sm text-muted-foreground">{c.body}</div>
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t space-y-2">
                <Textarea
                  id="comment-box"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={isReviewer ? "Write feedback to the submitter…" : "Reply to the reviewer…"}
                  rows={2}
                />
                {isReviewer && tenantCopy(tenant).rvReasonHint && <p className="text-xs text-muted-foreground">{tenantCopy(tenant).rvReasonHint}</p>}
                <div className="flex items-center gap-2">
                  {isReviewer ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || assisting}
                        onClick={() => assist?.draftRequestInfo && setComment(assist.draftRequestInfo)}
                      >
                        <PlumbMark className="w-3.5 h-3.5 mr-1.5" />Draft with {tenant.assistantName}
                      </Button>
                      <Button size="sm" disabled={busy || !comment.trim()} onClick={() => postComment("needs_info")}>
                        Send &amp; request info
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" disabled={busy || !comment.trim()} onClick={() => postComment(status === "needs_info" ? "submitted" : undefined)}>
                      {status === "needs_info" ? "Reply & resubmit" : "Reply"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
          </>
        )}
      </div>

      <div className={cn("w-full shrink-0", stepScreen ? "lg:w-[380px]" : "lg:w-[300px]")}>
        {isReviewer && !decided && reviewerDecidesEnabled(tenant) ? (
          <ReviewStepList
            steps={reviewSteps}
            currentStepKey={currentReviewStepKey}
            onNavigateStep={navigateToStep}
            tenant={tenant}
            submission={sub}
            status={status}
          />
        ) : isReviewer && !decided ? (
          <ReviewProcessRail
            submission={sub}
            tenant={tenant}
            activity={activity}
            lifecycleStage={getLifecycleStage(sub)}
            title={fd.useCaseTitle || "Untitled idea"}
            unitLabel={businessUnitLabel(getBusinessUnit(sub))}
            submitterName={fd.submitterName || "Anonymous"}
            submittedAt={sub.submittedAt}
            steps={reviewSteps}
            currentStepKey={currentReviewStepKey}
            onNavigateStep={navigateToStep}
            awaitingPlumb={awaitingPlumb}
            draftedByPlumb={draftedByPlumb}
            assistantName={tenant.assistantName}
            busy={busy}
            ownIdea={ownIdea}
            onReject={() => setStatus("rejected")}
            comment={comment}
            onCommentChange={setComment}
            onSend={() => postComment("needs_info")}
            sendDisabled={busy || !comment.trim()}
            onDraftWithPlumb={() => assist?.draftRequestInfo && setComment(assist.draftRequestInfo)}
            draftDisabled={busy || assisting}
          />
        ) : (
          <ReviewerRail submission={sub} tenant={tenant} activity={activity} />
        )}
      </div>
    </div>
  )
}
