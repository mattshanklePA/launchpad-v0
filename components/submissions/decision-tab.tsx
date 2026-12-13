"use client"

// "The decision" tab body for a DECIDED record (issue #206, mock `07
// Reviewer Detail - Decided.dc.html`, 07a): why it happened, Plumb's
// advisory read against it, and the last few messages with the submitter.
// Undecided records keep today's checklist body instead (see
// submission-detail.tsx's "Review" tab) — this component only ever renders
// once `status` is "approved" or "rejected".

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { AdvisoryTag } from "@/components/cockpit/advisory-tag"
import { PlumbMark } from "@/components/branding/plumb-mark"
import { DispositionControls } from "@/components/submissions/disposition-controls"
import type { SubmissionComment, SubmissionStatus } from "@/lib/reviewWorkflow"
import { formatKeystoneDate } from "@/components/dashboard/command-center-data"
import { cn } from "@/lib/utils"
import type { getPlumbRead } from "@/app/actions"
import { PlumbBob, SectionTitle } from "@/components/cockpit"
import { getTenant } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"

type Assist = NonNullable<Awaited<ReturnType<typeof getPlumbRead>>["read"]>

const DISPOSITION_GERUND: Record<Assist["suggestedDisposition"], string> = {
  approve: "approving",
  reject: "rejecting",
  request_info: "requesting more info",
}

/** "Plumb recommended {x}; the reviewer's decision agrees." / "...; the reviewer decided otherwise." — null while there's no assist read to compare against. Deterministic: driven only by whether `suggestedDisposition` matches the recorded `decision`. */
export function plumbAgreementSentence(assist: Assist | null, decision: "approved" | "rejected", lead?: string): string | null {
  if (!assist) return null
  const agrees = (decision === "approved" && assist.suggestedDisposition === "approve")
    || (decision === "rejected" && assist.suggestedDisposition === "reject")
  return `${lead ?? "Plumb recommended"} ${DISPOSITION_GERUND[assist.suggestedDisposition]}; ${agrees ? "the reviewer's decision agrees" : "the reviewer decided otherwise"}.`
}

export function DecisionTab({
  reasonText,
  decision,
  status,
  busy,
  onApprove,
  onReject,
  onRequestInfo,
  reversibilityText,
  showDispositionButtons,
  assistantName,
  assisting,
  assist,
  assistSavedAt = null,
  onProduceRead,
  comments,
  submitterFirstName,
  onSeeAllConversation,
  cockpit = false,
}: {
  reasonText: string
  decision: "approved" | "rejected"
  status: SubmissionStatus
  busy: boolean
  onApprove: () => void
  onReject: () => void
  onRequestInfo: () => void
  reversibilityText: string
  showDispositionButtons: boolean
  assistantName: string
  assisting: boolean
  assist: Assist | null
  /** ISO time the shown read was produced; null when it was not saved. */
  assistSavedAt?: string | null
  /** Produce a read on a decided record that has none saved (the only way one is made there). */
  onProduceRead?: () => void
  comments: SubmissionComment[]
  submitterFirstName: string
  onSeeAllConversation: () => void
  /** MOCK-3 (#440), ES2: the decided record as in the approved mock. */
  cockpit?: boolean
}) {
  const [showAnalysis, setShowAnalysis] = useState(false)
  const hasAnalysis = !!assist && (assist.strengths.length > 0 || assist.gaps.length > 0)
  const agreement = plumbAgreementSentence(assist, decision)
  const recent = comments.slice(-3)

  if (cockpit) {
    const copy = tenantCopy(getTenant())
    const word = copy.decisionRejectedWord.toLowerCase()
    const said = (t: string) => t.replace("{assistant}", assistantName)
    const cockpitAgreement = plumbAgreementSentence(assist, decision, said(copy.decisionAgreementLead))
    const readLabel = assistSavedAt ? said(copy.decisionReadLabel).replace("{date}", formatKeystoneDate(assistSavedAt)) : said(copy.decisionReadLabelNoDate)
    const count = comments.length === 1 ? copy.decisionMessagesOne : copy.decisionMessages.replace("{n}", String(comments.length))
    const BOX = "border border-[var(--ks-limestone-dark)] bg-white p-5"
    const LABEL = "m-0 mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"
    return (
      <div className="flex flex-col gap-[18px]">
        <section data-decided="why" className={BOX}>
          <p className={LABEL}>Why it was {decision === "approved" ? "approved" : word}</p>
          <p className="m-0 max-w-[900px] text-base leading-[1.6] text-[var(--ks-ink-900)]">{reasonText}</p>
          {showDispositionButtons && (
            <div className="flex flex-wrap items-center gap-2.5 pt-3">
              <DispositionControls status={status} busy={busy} chipStyle onApprove={onApprove} onRequestInfo={onRequestInfo} onReject={onReject} />
              <span className="ml-1 text-[12px] text-[var(--ks-ink-700)]">{reversibilityText}</span>
            </div>
          )}
        </section>

        <section data-decided="plumb-read" className={cn(BOX, "flex items-start gap-4")}>
          <PlumbBob className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className={LABEL}>{readLabel}</p>
            {assisting ? (
              <p className="m-0 text-[15px] text-[var(--ks-ink-700)]">{assistantName} is reading this submission…</p>
            ) : assist ? (
              <p className="m-0 max-w-[880px] text-[15px] leading-[1.6] text-[var(--ks-ink-900)]">{assist.verdict} {cockpitAgreement}</p>
            ) : onProduceRead ? (
              <p className="m-0 flex flex-wrap items-center gap-3 text-[15px] text-[var(--ks-ink-700)]">
                No saved read
                <button type="button" className="text-[13px] font-semibold text-primary hover:underline" onClick={onProduceRead}>Produce a read</button>
              </p>
            ) : null}
            {hasAnalysis && assist && (
              <>
                <button type="button" className="mt-2 flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline" aria-expanded={showAnalysis} onClick={() => setShowAnalysis((v) => !v)}>
                  {showAnalysis ? "Hide the full analysis" : "Read the full analysis"}
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showAnalysis && "rotate-180")} aria-hidden="true" />
                </button>
                {showAnalysis && (
                  <div className="mt-2 grid gap-4 border-t border-[var(--ks-limestone-dark)] pt-3 sm:grid-cols-2">
                    <div><div className="mb-1 text-xs font-semibold">Strengths</div><ul className="m-0 list-disc space-y-1 pl-4 text-sm">{assist.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                    <div><div className="mb-1 text-xs font-semibold">Gaps flagged</div><ul className="m-0 list-disc space-y-1 pl-4 text-sm">{assist.gaps.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <SectionTitle title="Conversation with the submitter" context={count} />
        <section data-decided="conversation" className={cn(BOX, "flex flex-col gap-3.5")}>
          {recent.length === 0 && <p className="m-0 text-sm text-[var(--ks-ink-700)]">No messages yet.</p>}
          {recent.map((c) => (
            <div key={c.id}>
              <p className={LABEL}>{c.authorName} · {c.authorRole} · {formatKeystoneDate(c.createdAt)}</p>
              <p className="m-0 text-sm leading-[1.45] text-[var(--ks-ink-900)]">{c.body}</p>
            </div>
          ))}
          <button type="button" className="self-start text-[13px] font-semibold text-primary hover:underline" onClick={onSeeAllConversation}>See all</button>
        </section>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <div className={cn("space-y-3 rounded-lg border border-border-subtle bg-card p-5 shadow-sm border-l-[3px]", decision === "approved" ? "border-l-healthy" : "border-l-alert")}>
        <span className="ks-microlabel">Why it was {decision === "approved" ? "approved" : "rejected"}</span>
        <p className="max-w-[70ch] text-[15px] leading-[1.65] text-foreground">{reasonText}</p>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {showDispositionButtons && (
            <DispositionControls
              status={status}
              busy={busy}
              chipStyle
              onApprove={onApprove}
              onRequestInfo={onRequestInfo}
              onReject={onReject}
            />
          )}
          <span className="ml-1 text-[12px] text-foreground-faint">{reversibilityText}</span>
        </div>
      </div>

      <div className="space-y-3.5 rounded-lg border border-border-subtle bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <PlumbMark className="h-[15px] w-[15px] shrink-0" />
            <span className="ks-microlabel">{assistantName}</span>
            <AdvisoryTag />
          </div>
          {hasAnalysis && (
            <button
              type="button"
              className="flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
              aria-expanded={showAnalysis}
              onClick={() => setShowAnalysis((v) => !v)}
            >
              {showAnalysis ? "Hide the full analysis" : "Read the full analysis"}
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showAnalysis && "rotate-180")} aria-hidden="true" />
            </button>
          )}
        </div>

        {assisting ? (
          <p className="text-[14.5px] text-muted-foreground">{assistantName} is reading this submission…</p>
        ) : assist ? (
          <>
            {assistSavedAt && (
              <p className="text-[12.5px] text-muted-foreground">{assistantName}&apos;s read from {formatKeystoneDate(assistSavedAt)}</p>
            )}
            <p className="text-[14.5px] leading-[1.6] text-foreground">
              {assist.verdict} {agreement}
            </p>
          </>
        ) : onProduceRead ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[14.5px] text-muted-foreground">No saved read</p>
            <button type="button" className="text-[13px] font-semibold text-primary hover:underline" onClick={onProduceRead}>
              Produce a read
            </button>
          </div>
        ) : null}

        {hasAnalysis && showAnalysis && assist && (
          <div className="grid gap-4 border-t border-border-subtle pt-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 text-xs font-medium text-healthy-foreground">Strengths</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                {assist.strengths.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-1 text-xs font-medium text-alert">Gaps flagged</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                {assist.gaps.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 rounded-lg border border-border-subtle bg-card p-5">
        <div className="flex items-baseline justify-between gap-4">
          <span className="ks-microlabel">Conversation with the submitter</span>
          <button type="button" className="text-[13px] font-semibold text-primary hover:underline" onClick={onSeeAllConversation}>
            See all
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {recent.length === 0 && <p className="text-sm text-muted-foreground">No messages yet.</p>}
          {recent.map((c, i) => (
            <div key={c.id} className={cn("flex flex-col gap-[3px]", i > 0 && "border-l-2 border-border-subtle pl-[18px]")}>
              <div className="text-[12.5px] text-muted-foreground">
                <span className="font-semibold text-foreground">{c.authorName}</span> · {c.authorRole} · {formatKeystoneDate(c.createdAt)}
              </div>
              <div className="max-w-[68ch] text-[14px] leading-[1.6]">{c.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
