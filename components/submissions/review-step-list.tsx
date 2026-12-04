"use client"

// F7-3 (#346), ES2 only (`features.reviewerDecides`): the right side of the
// review step screen. "Your review" is the page's one step list (done, current,
// to do, each a mark plus a word), and "The submission" sits below it. No record
// code, no second counter. Presentation only.

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { formatKeystoneDate } from "@/components/dashboard/command-center-data"
import { StatusTag } from "@/components/submissions/record-cockpit"
import type { Submission } from "@/lib/submissions"
import type { TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import { optionLabel } from "@/lib/optionLabel"
import { businessUnitLabel, getBusinessUnit, type SubmissionStatus } from "@/lib/reviewWorkflow"
import { combinedSummary, type CombinedLine } from "@/lib/combine"
import { moreOffices } from "@/lib/combineCopy"
import type { ReviewStep, ReviewStepKey } from "@/lib/reviewSteps"
import { cn } from "@/lib/utils"

/** The short name of a step in the list, from the tenant's copy. */
export function stepWord(copy: ReturnType<typeof tenantCopy>, key: ReviewStepKey): string {
  const words: Record<ReviewStepKey, string> = {
    cluster: copy.stepWordCluster,
    high_impact: copy.stepWordHighImpact,
    rmf: copy.stepWordRmf,
    governance: copy.stepWordFields,
    disposition: copy.stepWordDecide,
  }
  return words[key]
}

export type StepState = "done" | "current" | "todo"

export function stepState(step: ReviewStep, currentKey: ReviewStepKey): StepState {
  if (step.key === currentKey) return "current"
  return step.settled ? "done" : "todo"
}

export function ReviewStepList({
  steps,
  currentStepKey,
  onNavigateStep,
  tenant,
  submission,
  status,
  showSteps = true,
}: {
  steps: ReviewStep[]
  currentStepKey: ReviewStepKey
  onNavigateStep: (key: ReviewStepKey) => void
  tenant: TenantConfig
  submission: Submission
  status: SubmissionStatus
  /** MOCK-4: false for a leader on the overlap group, who sees the submission without the review steps. */
  showSteps?: boolean
}) {
  const copy = tenantCopy(tenant)
  const [expanded, setExpanded] = useState(false)
  const fd = submission.formData
  const stateWord: Record<StepState, string> = { done: copy.stepDone, current: copy.stepCurrent, todo: copy.stepToDo }

  const full: [string, string][] = (
    [
      ["Proposed solution", fd.solutionSummary || fd.proposedSolution || ""],
      ["Business value", fd.businessValueSummary || fd.businessValue || ""],
      ["Success metrics", fd.metricsSummary || fd.successMetrics || ""],
      ["Executive summary", fd.executiveSummary || ""],
    ] as [string, string][]
  ).filter(([, v]) => v.trim())

  // A combined idea keeps its lines in `combinedLines`: show the lead office's line and how many more offices have one.
  const combined = (fd as unknown as { combinedLines?: Record<string, CombinedLine[]> }).combinedLines
  const fromCombined = (key: string): string => {
    const sum = combinedSummary(combined?.[key])
    return sum ? (sum.more > 0 ? `${sum.text} ${moreOffices(sum.more)}` : sum.text) : ""
  }
  const facts: [string, string][] = [
    ["Problem", fromCombined("problem") || fd.problemDefinition || fd.coreProblem || "Not yet set"],
    ["Who uses it", fromCombined("users") || fd.targetUserSummary || fd.targetUserContext || (fd.targetAudience ? optionLabel(tenant, fd.targetAudience, ["targetAudiences"]) : "") || "Not yet set"],
    ["Data", fromCombined("data") || fd.trainingDataDescription?.trim() || "Not yet set"],
  ]

  const titles: Record<ReviewStepKey, string> = {
    cluster: copy.stepTitleCluster,
    high_impact: copy.stepTitleHighImpact,
    rmf: copy.stepTitleRmf,
    governance: copy.stepTitleFields,
    disposition: copy.stepTitleDecide,
  }
  const LABEL = "m-0 mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {showSteps ? <section aria-label={copy.stepYourReview} className="border border-[var(--ks-limestone-dark)] bg-white p-5">
        <p className={LABEL}>{copy.stepYourReview}</p>
        <ol className="m-0 list-none p-0">
          {steps.map((step) => {
            const state = stepState(step, currentStepKey)
            return (
              <li key={step.key}>
                <button
                  type="button"
                  aria-current={state === "current" ? "step" : undefined}
                  onClick={() => onNavigateStep(step.key)}
                  className="flex w-full items-center gap-2 py-1.5 text-left text-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span
                    aria-hidden="true"
                    data-step-state={state}
                    className={cn(
                      "h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[var(--ks-ink-900)]",
                      state === "done" ? "bg-[var(--ks-ink-900)]" : state === "current" ? "bg-[var(--ks-amber)]" : "bg-white",
                    )}
                  />
                  <span className={cn(state === "current" ? "font-bold text-[var(--ks-ink-900)]" : "text-[var(--ks-ink-700)]")}>{titles[step.key]}</span>
                  <span data-step-word className="sr-only">{stateWord[state]}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section> : null}

      <section id="review-submission" aria-label={copy.stepSubmissionTitle} className="flex flex-col gap-2.5 border border-[var(--ks-limestone-dark)] bg-white p-5">
        <p className={LABEL}>{copy.stepSubmissionTitle}</p>
        <div>
          <StatusTag status={status} />
        </div>
        <p className="m-0 mt-1 break-words font-heading text-[17px] font-bold leading-[1.3] text-[var(--ks-ink-900)]">{fd.useCaseTitle || "Untitled idea"}</p>
        <p className="m-0 break-words text-xs leading-[1.5] text-[var(--ks-ink-700)]">
          {businessUnitLabel(getBusinessUnit(submission))} · {fd.submitterName || "Anonymous"} · submitted {formatKeystoneDate(submission.submittedAt)}
        </p>
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8 gap-y-[18px]">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className={LABEL}>{label}</dt>
              <dd className="m-0 break-words text-[14px] leading-[1.45] text-[var(--ks-ink-900)]">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 text-left text-[14px] font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline"
        >
          {copy.stepReadFull}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </button>
        {expanded && (
          <div className="flex flex-col gap-3 border-t border-[var(--ks-limestone-dark)] pt-3">
            {full.length === 0 ? <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">Nothing more has been written.</p> : null}
            {full.map(([label, value]) => (
              <div key={label}>
                <div className="text-[13px] font-medium">{label}</div>
                <p className="m-0 whitespace-pre-wrap break-words text-[13px] text-[var(--ks-ink-700)]">{value}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
