"use client"

// NL-6 (#287): the review record on ES2 (`features.cockpitLook`), before a
// decision. Presentation only: every word comes from the caller (today's
// strings) and nothing here reads, saves or calls anything.

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { withMissingLink } from "@/components/submissions/missing-link"
import { SectionTitle, SquareTag, useCockpitBand, type SquareTagTone } from "@/components/cockpit"
import { statusLabel as statusWord, type SubmissionStatus } from "@/lib/reviewWorkflow"
import type { KeystoneStatus } from "@/lib/statusTokens"

const STATUS_TONE: Record<SubmissionStatus, KeystoneStatus> = {
  draft: "neutral",
  submitted: "neutral",
  in_review: "attention",
  needs_info: "alert",
  approved: "healthy",
  rejected: "alert",
  combined: "neutral",
}

export function StatusTag({ status, tenant }: { status: SubmissionStatus; tenant?: Parameters<typeof statusWord>[1] }) {
  return <SquareTag tone={STATUS_TONE[status]}>{statusWord(status, tenant)}</SquareTag>
}

/**
 * NL-10 (#311): the record's eyebrow "office · record ID · status" and its full
 * idea title go in the page band (no second band, no cut-off). Renders nothing itself.
 */
export function RecordBandContent({
  placeLabel,
  status,
  title,
  statusLabel,
  justSubmitted,
  step,
}: {
  /** NL-13: program short name, or the office short name when it has no programs. Never a record ID. */
  placeLabel: string
  status: SubmissionStatus
  title: string
  /** Replaces the status word in the eyebrow (NL-7: "Decided" once the record is final). */
  statusLabel?: string
  /** F7-4 (#347): adds "Just submitted" to the eyebrow. The caller passes true only within 24 hours of submitting. */
  justSubmitted?: boolean
  /** MOCK-3: a reviewer in the step screen. The eyebrow reads "Review · place · Step n of m"; the title is the step's question. */
  step?: { label: string; of: string }
}) {
  useCockpitBand({
    eyebrow: `${step ? `${step.label} · ${placeLabel} · ${step.of}` : `${placeLabel} · ${statusLabel ?? statusWord(status)}`}${justSubmitted ? " · Just submitted" : ""}`.toUpperCase(),
    title,
  })
  return null
}

export type KeyFact = { /** MOCK-3: where the decision panel puts this fact. */ role?: "decision" | "lock"; label: string; value: ReactNode; reason?: string; tone?: SquareTagTone; tag?: boolean; /** FIX-20: takes the whole row. */ wide?: boolean }

/** K5 label and value grid. A `tag` fact renders its value as a K6 square tag; `reason` sits right beside it. */
export function KeyFacts({ facts }: { facts: KeyFact[] }) {
  return (
    <dl
      data-cockpit="key-facts"
      className="m-0 grid grid-cols-1 gap-x-8 gap-y-4 border border-[var(--ks-limestone-dark)] bg-white p-5 sm:grid-cols-3"
    >
      {facts.map((f) => (
        <div key={f.label} className={f.wide ? "sm:col-span-3" : f.reason ? "sm:col-span-2" : undefined}>
          <dt className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{f.label}</dt>
          <dd className="m-0 flex flex-wrap items-center gap-2 text-sm leading-[1.45] text-[var(--ks-ink-900)]">
            {f.tag ? <SquareTag tone={f.tone}>{f.value}</SquareTag> : f.value}
            {f.reason ? <span>{withMissingLink(f.reason)}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * NL-7 (#288), MOCK-3 (#440): "The decision" panel on a decided record. A top rule in the decision's colour; the
 * label and the decision tag on the left, a label and value grid in the middle, a "Locked" tag on the right when the
 * server-side lock (lib/decisionLock.ts) applies. Presentation only: the caller passes values it already shows,
 * and omits facts it does not have.
 */
export function DecisionBlock({ title, decision, facts }: { title: string; decision: "approved" | "rejected"; facts: KeyFact[] }) {
  const lead = facts.find((f) => f.role === "decision")
  const lock = facts.find((f) => f.role === "lock")
  const rest = facts.filter((f) => !f.role)
  return (
    <section
      data-cockpit="decision-block"
      data-decision={decision}
      className={cn(
        "flex flex-wrap items-center gap-5 border border-[var(--ks-limestone-dark)] border-t-[3px] bg-white p-5",
        decision === "rejected" ? "border-t-[var(--ks-alert)]" : "border-t-[var(--ks-on-track)]",
      )}
    >
      <div className="flex min-w-[220px] flex-col gap-1.5">
        <p className="m-0 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{title}</p>
        {lead ? <SquareTag tone={lead.tone} icon={decision === "rejected" ? <CrossIcon /> : undefined}>{lead.value}</SquareTag> : null}
      </div>
      <dl className="m-0 grid min-w-[260px] flex-1 grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8 gap-y-4">
        {rest.map((f) => (
          <div key={f.label} className={f.wide ? "col-span-full" : undefined}>
            <dt className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{f.label}</dt>
            <dd className="m-0 flex flex-wrap items-center gap-2 text-sm leading-[1.45] text-[var(--ks-ink-900)]">
              {f.tag ? <SquareTag tone={f.tone}>{f.value}</SquareTag> : f.value}
              {f.reason ? <span>{f.reason}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      {lock ? <SquareTag tone="neutral" icon={<LockIcon />}>{lock.value}</SquareTag> : null}
    </section>
  )
}

const CrossIcon = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0"><path d="M2 2l6 6M8 2l-6 6" stroke="var(--ks-alert)" strokeWidth="1.8" fill="none" /></svg>
)
const LockIcon = () => (
  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
    <rect x="2" y="5" width="8" height="6" fill="var(--ks-ink-900)" />
    <path d="M4 5V3.5a2 2 0 0 1 4 0V5" fill="none" stroke="var(--ks-ink-900)" strokeWidth="1.4" />
  </svg>
)
