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

export type KeyFact = { /** MOCK-3: where the decision panel puts this fact. */ role?: "decision" | "lock" | "risk"; label: string; value: ReactNode; reason?: string; tone?: SquareTagTone; tag?: boolean; /** FIX-20: takes the whole row. */ wide?: boolean }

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
 * NL-7 (#288), MOCK-3 (#440), FIX-41: "The decision" panel on a decided record (ES2). Matt's pick "B", 5 Dec:
 * a tinted verdict panel on the left (label, the decision in large type, the risk level and its reason), the
 * other facts in a two-column grid on the right, and the server-side lock (lib/decisionLock.ts) shown beside
 * the Record line. Presentation only: the caller passes values it already shows, and omits facts it does not have.
 */
export function DecisionBlock({ title, decision, facts }: { title: string; decision: "approved" | "rejected"; facts: KeyFact[] }) {
  const lead = facts.find((f) => f.role === "decision")
  const lock = facts.find((f) => f.role === "lock")
  const risk = facts.find((f) => f.role === "risk")
  const rest = facts.filter((f) => !f.role)
  const rejected = decision === "rejected"
  return (
    <section
      data-cockpit="decision-block"
      data-decision={decision}
      className="flex flex-wrap overflow-hidden rounded-lg border border-[var(--ks-limestone-dark)] bg-white"
    >
      <div
        data-cockpit="decision-lead"
        data-tone={decision}
        className={cn(
          "flex flex-[1_1_300px] flex-col gap-3 border-b p-6 sm:border-b-0 sm:border-r",
          rejected ? "border-[#E7C7C0] bg-[#FBEDEA]" : "border-[#BFE0D4] bg-[#EAF5F0]",
        )}
      >
        <p className="m-0 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{title}</p>
        {lead ? (
          <p
            data-cockpit="decision-verdict"
            className={cn(
              "m-0 flex items-center gap-2.5 font-[family-name:var(--font-head)] text-[30px] font-black leading-none tracking-[-0.02em]",
              rejected ? "text-[#A23A2C]" : "text-[#1F7A5E]",
            )}
          >
            {rejected ? <CrossIcon size={18} /> : <CheckIcon />}
            {lead.value}
          </p>
        ) : null}
        {risk ? (
          <div className="flex items-start gap-2.5">
            <SquareTag tone={risk.tone}>{risk.value}</SquareTag>
            {risk.reason ? <span className="text-sm leading-[1.45] text-[var(--ks-ink-900)]">{risk.reason}</span> : null}
          </div>
        ) : null}
      </div>
      <dl
        data-cockpit="decision-facts"
        className="m-0 grid flex-[2_1_380px] grid-cols-1 content-center gap-x-7 gap-y-[18px] p-6 sm:grid-cols-2"
      >
        {rest.map((f, i) => {
          const isRecord = lock && i === rest.length - 1
          return (
            <div key={f.label} className={f.wide ? "col-span-full" : undefined}>
              <dt className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{f.label}</dt>
              <dd className="m-0 flex flex-wrap items-center gap-1.5 text-[15px] leading-[1.45] text-[var(--ks-ink-900)]">
                {isRecord ? (
                  // FIX-48: the lock icon stays on the same line as its words.
                  <span data-cockpit="record-locked">
                    <LockIcon inline />
                    {`${lock.value} · `}
                    {f.value}
                  </span>
                ) : (
                  <>
                    {f.tag ? <SquareTag tone={f.tone}>{f.value}</SquareTag> : f.value}
                    {f.reason ? <span>{f.reason}</span> : null}
                  </>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

const CrossIcon = ({ size = 10 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" className="shrink-0"><path d="M2 2l6 6M8 2l-6 6" stroke="var(--ks-alert)" strokeWidth="1.8" fill="none" /></svg>
)
const CheckIcon = () => (
  <svg width="18" height="18" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0"><path d="M1.5 5.5l2.5 2.5 4.5-5.5" stroke="var(--ks-on-track)" strokeWidth="1.6" fill="none" /></svg>
)
const LockIcon = ({ inline = false }: { inline?: boolean }) => (
  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" className={inline ? "mr-1.5 inline-block align-[-1px]" : "shrink-0"}>
    <rect x="2" y="5" width="8" height="6" fill="var(--ks-ink-900)" />
    <path d="M4 5V3.5a2 2 0 0 1 4 0V5" fill="none" stroke="var(--ks-ink-900)" strokeWidth="1.4" />
  </svg>
)
