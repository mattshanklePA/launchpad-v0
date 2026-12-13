"use client"

// F7-3 (#346), ES2 only (`features.reviewerDecides`): the review step screen.
// One step at a time, top to bottom: what the record says, Plumb's advice in
// its own marked box, "Your answer" (starts empty), and the two buttons. The
// right side is review-step-list.tsx. Nothing is chosen for the reviewer: the
// radio buttons start empty unless the reviewer already answered, and the
// decision buttons carry no main style until a decision is on the record.
// Overlap, inventory fields and decision keep today's controls inside the frame.

import { useRef, useState, type ReactNode } from "react"
import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { withMissingLink } from "@/components/submissions/missing-link"
import { PlumbMark } from "@/components/branding/plumb-mark"
import { PlumbClusterRecommendation } from "@/components/clusters/plumb-cluster-recommendation"
import { ClusterMembers } from "@/components/clusters/cluster-members"
import { ClusterProfiles } from "@/components/clusters/cluster-profiles"
import { ClusterDecision } from "@/components/clusters/cluster-decision"
import { GovernanceCapturePanel } from "@/components/submissions/governance-capture-panel"
import { DispositionControls } from "@/components/submissions/disposition-controls"
import { PlumbBob, SectionTitle, SquareTag } from "@/components/cockpit"
import { SimilarWorkAtIntake } from "@/components/submissions/similar-work-at-intake"
import type { ReviewProcessProps } from "@/components/submissions/review-process"
import { tenantCopy } from "@/lib/tenant/copy"
import { NONE_YET, readReviewerStep } from "@/lib/reviewerDecision"
import {
  decideStepSave,
  highImpactChoices,
  HIGH_IMPACT_LABELS,
  needsAttentionLine,
  missingRiskSteps,
  RISK_MISSING_ANCHOR,
  rmfChoices,
  savedAnswerOrNull,
  stepAdvice,
  decideAdvice,
  type StepChoice,
} from "@/lib/reviewStepScreen"
import { RMF_OVERALL_LABELS, type RmfRiskLevel } from "@/lib/nistRmf"
import { computeRiskProfile } from "@/lib/riskProfile"
import { buildRiskAnswersPatch, confirmedRiskOverall, prefillRiskAnswers, rmfProfileFromRiskAnswers, riskQuestionList, type RiskAnswers, type RiskQuestionKey } from "@/lib/riskQuestions"
import { missingBeforeApproval, nextReviewStep, previousReviewStep, type ReviewStepKey } from "@/lib/reviewSteps"
import { statusLabel } from "@/lib/reviewWorkflow"
import { spellCount } from "@/components/dashboard/command-center-data"
import { cn } from "@/lib/utils"

export type ReviewStepScreenProps = ReviewProcessProps & {
  /** Saves the high-impact answer. A reason goes with it when the answer differs from Plumb's. */
  onSaveHighImpactAnswer: (answer: "high_impact" | "presumed_not_high_impact" | "not_high_impact", reason?: string) => Promise<boolean>
  /**
   * Saves the risk-framework answer (a level). The page confirms when it equals Plumb's level and overrides when it does not.
   * FIX-22: `answer` is null when only the four risk questions changed; `risk` carries those answers.
   */
  onSaveRmfAnswer: (answer: RmfRiskLevel | null, reason?: string, risk?: Record<string, string>) => Promise<boolean>
}

const BOX = "border border-[var(--ks-limestone-dark)] bg-white p-5"
const LABEL = "m-0 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"

type WaitState = { reading: boolean; failed: boolean; draftDone: boolean; adviceDone: boolean }

function AdviceBox({
  wait,
  copy,
  assistantName,
  tag,
  suggestsLabel,
  notSureLabel,
  noAdvice,
  advice,
  children,
}: {
  wait?: WaitState
  copy?: ReturnType<typeof tenantCopy>
  assistantName?: string
  tag: string
  suggestsLabel: string
  notSureLabel: string
  noAdvice: string
  advice: ReturnType<typeof stepAdvice>
  children?: ReactNode
}) {
  const empty = !advice.suggests && !children
  const say = (t?: string) => (t ?? "").replace("{assistant}", assistantName ?? "")
  const waiting = !!wait?.reading && !!copy
  const failed = !waiting && !!wait?.failed && !!copy
  const line = (label: string, done: boolean) => (
    <li data-review="wait-line" className="flex items-center justify-between gap-4 text-[14px] text-[var(--ks-ink-900)]">
      <span>{label}</span>
      <span className={cn("font-semibold", done ? "text-[var(--ks-ink-700)]" : "text-[var(--ks-ink-900)]")}>{done ? copy!.waitDone : copy!.waitWorking}</span>
    </li>
  )
  const heading = !waiting && !failed && !empty && advice.suggests
  return (
    <section aria-label={waiting ? say(copy!.waitTitle) : tag} data-review="plumb-advice" className={cn(BOX, "flex flex-col gap-2.5 border-t-[3px] border-t-[var(--ks-active-blue-dark)]")}>
      <div className="flex items-center gap-3">
        <PlumbBob className="shrink-0" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span>
            <SquareTag tone="info" icon={<></>} className="border-[var(--ks-active-blue-dark)] bg-[var(--ks-active-blue-dark)] text-white">
              {tag}
            </SquareTag>
          </span>
          {heading ? (
            <p data-review="advice-heading" className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">
              {suggestsLabel} {advice.suggests}
            </p>
          ) : null}
        </div>
      </div>
      {waiting ? (
        <>
          <p className="m-0 text-[14.5px] font-semibold text-[var(--ks-ink-900)]">{say(copy!.waitReading)}</p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-live="polite">
            {line(copy!.waitDraftLine, wait!.draftDone)}
            {line(copy!.waitAdviceLine, wait!.adviceDone)}
          </ul>
        </>
      ) : failed ? (
        <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">{say(copy!.waitUnavailable)}</p>
      ) : empty ? (
        <p className="m-0 text-[14px] text-[var(--ks-ink-700)]">{noAdvice}</p>
      ) : (
        <>
          {advice.reasons.length > 0 ? (
            <ul className="m-0 list-disc space-y-1 pl-5 text-[14px] leading-[1.6] text-[var(--ks-ink-900)]">
              {advice.reasons.map((r, i) => (
                <li key={i}>{withMissingLink(r)}</li>
              ))}
            </ul>
          ) : null}
          {children}
          {advice.notSure ? (
            <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">
              <span className="font-semibold">{notSureLabel}</span> {advice.notSure}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

function ChoiceStep({
  stepKey,
  choices,
  savedAnswer,
  suggestion,
  reasonLabel,
  nothingSelected,
  title,
  busy,
  onSave,
  beforeBox,
  extraDirty = false,
  nextLabel,
  backLabel,
  onBack,
  onGo,
}: {
  stepKey: ReviewStepKey
  choices: StepChoice[]
  savedAnswer: string
  suggestion: string
  reasonLabel: string
  nothingSelected: string
  title: string
  busy: boolean
  onSave: (answer: string | null, reason: string | undefined) => Promise<boolean>
  /** FIX-22: a block above the answer box (the risk questions), and whether it holds something still to save. */
  beforeBox?: ReactNode
  extraDirty?: boolean
  nextLabel: string | null
  backLabel: string | null
  onBack: () => void
  onGo: () => void
}) {
  const [chosen, setChosen] = useState<string | null>(savedAnswerOrNull(savedAnswer))
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState("")

  const save = async () => {
    const out = decideStepSave({ suggestion, saved: savedAnswer, chosen, reason })
    if (out.kind === "need_reason") {
      setMessage(out.message)
      return
    }
    setMessage("")
    if (out.kind === "save" || (out.kind === "go" && extraDirty)) {
      let saved = false
      try {
        saved = await onSave(out.kind === "save" ? out.answer : null, out.kind === "save" ? out.reason : undefined)
      } catch {
        saved = false
      }
      if (!saved) {
        setMessage("That answer was not saved. Try again.")
        return
      }
    }
    onGo()
  }

  return (
    <>
      {beforeBox}
      <fieldset className={cn(BOX, "m-0 flex min-w-0 flex-col gap-3")}>
        <legend className="float-left w-full p-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{title}</legend>
        <p className="m-0 clear-both text-[14px] text-[var(--ks-ink-700)]" id={`${stepKey}-none`}>
          {nothingSelected}
        </p>
        <div role="radiogroup" aria-describedby={`${stepKey}-none`} className="flex flex-col gap-2">
          {choices.map((c) => (
            <label key={c.value} className="flex cursor-pointer items-start gap-2.5 text-[14.5px] text-[var(--ks-ink-900)]">
              <input
                type="radio"
                name={`${stepKey}-answer`}
                value={c.value}
                checked={chosen === c.value}
                disabled={busy}
                onChange={() => {
                  setChosen(c.value)
                  setMessage("")
                }}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <span className="min-w-0 break-words">{c.label}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${stepKey}-reason`} className={LABEL}>
            {reasonLabel}
          </label>
          <input
            id={`${stepKey}-reason`}
            type="text"
            value={reason}
            disabled={busy}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={message ? `${stepKey}-msg` : undefined}
            aria-invalid={message ? true : undefined}
            className="w-full rounded-[5px] border border-[var(--ks-limestone-dark)] bg-white px-3 py-2 text-[14px] text-[var(--ks-ink-900)]"
          />
        </div>
      </fieldset>
      <StepButtons
        busy={busy}
        nextLabel={nextLabel}
        backLabel={backLabel}
        onSave={save}
        onBack={onBack}
        message={message}
        messageId={`${stepKey}-msg`}
      />
    </>
  )
}

function StepButtons({
  busy,
  nextLabel,
  backLabel,
  onSave,
  onBack,
  message,
  messageId,
}: {
  busy: boolean
  nextLabel: string | null
  backLabel: string | null
  onSave?: () => void
  onBack: () => void
  message?: string
  messageId?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {nextLabel && onSave ? (
          <Button type="button" className="rounded-[5px] font-semibold" disabled={busy} onClick={onSave}>
            {nextLabel}
          </Button>
        ) : null}
        {backLabel ? (
          <Button type="button" variant="outline" className="rounded-[5px] font-semibold" disabled={busy} onClick={onBack}>
            {backLabel}
          </Button>
        ) : null}
      </div>
      <p id={messageId} role="status" aria-live="polite" className={cn("m-0 text-[13px] text-[var(--ks-ink-900)]", !message && "sr-only")}>
        {message}
      </p>
    </div>
  )
}

function RiskQuestionsBlock({
  copy,
  selected,
  prefill,
  touched,
  reviewed,
  busy,
  onChoose,
}: {
  copy: ReturnType<typeof tenantCopy>
  selected: RiskAnswers
  prefill: ReturnType<typeof prefillRiskAnswers>
  touched: Set<RiskQuestionKey>
  reviewed: boolean
  busy: boolean
  onChoose: (key: RiskQuestionKey, value: string) => void
}) {
  return (
    <section aria-label={copy.riskQTitle} data-review="risk-questions" className={cn(BOX, "flex min-w-0 flex-col gap-4")}>
      <SectionTitle title={copy.riskQTitle} />
      {riskQuestionList(copy).map((q) => {
        const isDraft = prefill[q.key].draft && !touched.has(q.key) && !reviewed && selected[q.key] === prefill[q.key].value
        return (
          <fieldset key={q.key} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="p-0 text-[14.5px] font-semibold text-[var(--ks-ink-900)]">
              {q.question}
              {isDraft ? (
                <span data-review="plumb-draft" className="ml-2">
                  <SquareTag tone="info">{copy.riskQDraftMark}</SquareTag>
                </span>
              ) : null}
            </legend>
            <div role="radiogroup" className="flex flex-wrap gap-x-5 gap-y-2">
              {q.options.map((o) => (
                <label key={o.value} className="flex cursor-pointer items-start gap-2.5 text-[14.5px] text-[var(--ks-ink-900)]">
                  <input
                    type="radio"
                    name={`risk-${q.key}`}
                    value={o.value}
                    checked={selected[q.key] === o.value}
                    disabled={busy}
                    onChange={() => onChoose(q.key, o.value)}
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <span className="min-w-0 break-words">{o.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )
      })}
    </section>
  )
}

export function ReviewStepScreen(props: ReviewStepScreenProps) {
  const {
    submission, tenant, status, busy, setBusy, assistantName,
    steps, currentStepKey, onNavigateStep,
    cluster, clusterAllMembers, rationalizationDecision, onClusterDecided,
    fd, highImpactRec, onSaveHighImpactAnswer,
    resolvedRmf, onSaveRmfAnswer,
    governanceApplicableCount, draftedByPlumb, confirmedByReviewer, byName, byEmail, onGovernanceSaved, governanceDraft,
    blockReason, onApprove, onRequestInfo, onReject,
    comment, onCommentChange, onSend, sendDisabled, onDraftWithPlumb, draftDisabled,
    reading, governanceDone, recommendationDone, readFailed, onSkipToSteps,
  } = props

  const copy = tenantCopy(tenant)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [confirmReject, setConfirmReject] = useState(false)
  const saveFieldsRef = useRef<(() => Promise<void>) | null>(null)
  // FIX-22: the four risk questions. Each starts from the submission (or Plumb's read) and is marked a draft until touched.
  const riskPrefill = prefillRiskAnswers(props.fd, governanceDraft)
  const [riskSelected, setRiskSelected] = useState<RiskAnswers>(() => ({
    involvesSensitiveData: riskPrefill.involvesSensitiveData.value,
    aiDecisionalImpact: riskPrefill.aiDecisionalImpact.value,
    aiHumanReview: riskPrefill.aiHumanReview.value,
    aiModelSourcing: riskPrefill.aiModelSourcing.value,
  }))
  const [riskTouched, setRiskTouched] = useState<Set<RiskQuestionKey>>(new Set())

  const current = steps.find((s) => s.key === currentStepKey) ?? steps[0]
  const next = nextReviewStep(steps, current.key)
  const previous = previousReviewStep(steps, current.key)
  const clusterCount = cluster?.memberIds.length ?? 0
  const leadId = cluster ? (rationalizationDecision?.leadSubmissionId || selectedLeadId || cluster.memberIds[0]) : ""


  // FIX-20: with the cockpit look on, Approve waits until high impact, risk framework and inventory fields are answered.
  const gateKey = tenant.features.cockpitLook ? missingBeforeApproval(steps) : null
  const gateLine = gateKey ? { high_impact: copy.approveNeedsHighImpact, rmf: copy.approveNeedsRmf, governance: copy.approveNeedsFields }[gateKey] : ""
  const gateStep = gateKey ? steps.find((s) => s.key === gateKey) : undefined

  const nextLabel = next ? copy.stepSaveGo.replace("{n}", String(next.index)) : null
  const backLabel = previous ? copy.stepBack.replace("{n}", String(previous.index)) : null
  const onBack = () => previous && onNavigateStep(previous.key)
  const onGo = () => next && onNavigateStep(next.key)
  const wait: WaitState = { reading: !!reading, failed: !!readFailed, draftDone: !!governanceDone, adviceDone: !!recommendationDone }
  const adviceProps = { wait, copy, assistantName, tag: copy.stepAdviceTag, suggestsLabel: copy.stepSuggests, notSureLabel: copy.stepNotSure, noAdvice: copy.stepNoAdvice }

  // What the record says, in plain words.
  const hiRead = readReviewerStep("highImpact", fd, tenant)
  // FIX-39 (ES2): Plumb's risk suggestion reads the four answers on screen, saved or not yet.
  const riskAnswersToSave = buildRiskAnswersPatch(riskSelected, props.fd)
  const rmfFd = copy.riskQTitle ? { ...fd, ...riskAnswersToSave } : fd
  const rmfRead = resolvedRmf ? readReviewerStep("rmf", rmfFd, tenant) : null
  const answerWord = (answer: string, labels: Record<string, string>) => (answer === NONE_YET ? null : labels[answer] ?? answer)
  const recordSays: Record<ReviewStepKey, string> = {
    cluster: cluster
      ? `This idea is one of ${spellCount(clusterCount).toLowerCase()} ideas from ${spellCount(cluster.bureaus.length).toLowerCase()} ${tenant.tierLabels.unitPlural.toLowerCase()} that overlap.${rationalizationDecision ? " A decision is on record." : " No decision is on record yet."}`
      : "",
    high_impact: answerWord(hiRead.answer, HIGH_IMPACT_LABELS)
      ? `On record: ${answerWord(hiRead.answer, HIGH_IMPACT_LABELS)}.`
      : "No high impact answer is on record yet.",
    rmf: resolvedRmf
      ? `The risk framework reads: ${RMF_OVERALL_LABELS[(tenant.features.cockpitLook ? confirmedRiskOverall(resolvedRmf, props.fd) : null) ?? resolvedRmf.effectiveOverall]}.${rmfRead && rmfRead.answer !== NONE_YET ? " A reviewer has answered." : " No reviewer has answered yet."}`
      : "",
    governance: `${confirmedByReviewer} of ${governanceApplicableCount} inventory fields have an answer a reviewer chose.`,
    disposition: `Status: ${statusLabel(status, tenant)}.`,
  }
  const attentionLine = current.key === "rmf" && resolvedRmf ? needsAttentionLine(resolvedRmf.profile, resolvedRmf.effectiveOverall, copy.stepNeedsAttention) : null

  const missingList = current.key === "rmf" && resolvedRmf ? missingRiskSteps(resolvedRmf.profile, resolvedRmf.effectiveOverall) : null

  // FIX-39 (ES2): one line on the Decide step from the three saved steps. Null where the site has no words for it.
  const decideLine = copy.stepDecideApprove
    ? decideAdvice(copy, { risk: computeRiskProfile(fd).level, highImpact: String(fd.highImpact ?? ""), fieldsSet: !!steps.find((s) => s.key === "governance")?.settled })
    : null

  let body: ReactNode = null
  if (current.key === "high_impact") {
    body = (
      <>
        <AdviceBox {...adviceProps} advice={stepAdvice("high_impact", { highImpact: { recommendation: hiRead.suggestion === "high_impact" ? "yes" : "no", reasons: highImpactRec.reasons } })} />
        <ChoiceStep
          key={`${current.key}:${hiRead.answer}`}
          stepKey="high_impact"
          choices={highImpactChoices()}
          savedAnswer={hiRead.answer}
          suggestion={hiRead.suggestion}
          reasonLabel={copy.stepReasonLabel}
          nothingSelected={copy.stepNothingSelected}
          title={copy.stepYourAnswer}
          busy={busy}
          onSave={(a, r) => onSaveHighImpactAnswer(a as Parameters<typeof onSaveHighImpactAnswer>[0], r)}
          nextLabel={nextLabel}
          backLabel={backLabel}
          onBack={onBack}
          onGo={onGo}
        />
      </>
    )
  } else if (current.key === "rmf" && resolvedRmf && rmfRead) {
    body = (
      <>
        <AdviceBox {...adviceProps} advice={stepAdvice("rmf", { rmf: { profile: tenant.features.cockpitLook ? rmfProfileFromRiskAnswers(resolvedRmf.profile, rmfFd) : resolvedRmf.profile } })} />
        <ChoiceStep
          key={`${current.key}:${rmfRead.answer}`}
          stepKey="rmf"
          beforeBox={
            copy.riskQTitle ? (
              <RiskQuestionsBlock
                copy={copy}
                selected={riskSelected}
                prefill={riskPrefill}
                touched={riskTouched}
                reviewed={rmfRead.answer !== NONE_YET}
                busy={busy}
                onChoose={(key, value) => {
                  setRiskSelected((prev) => ({ ...prev, [key]: value }))
                  setRiskTouched((prev) => new Set(prev).add(key))
                }}
              />
            ) : null
          }
          extraDirty={!!copy.riskQTitle && Object.keys(riskAnswersToSave).length > 0}
          choices={rmfChoices(rmfRead.suggestion)}
          savedAnswer={rmfRead.answer}
          suggestion={rmfRead.suggestion}
          reasonLabel={copy.stepReasonLabel}
          nothingSelected={copy.stepNothingSelected}
          title={copy.stepYourAnswer}
          busy={busy}
          onSave={(a, r) => onSaveRmfAnswer(a as RmfRiskLevel | null, r, copy.riskQTitle ? riskAnswersToSave : undefined)}
          nextLabel={nextLabel}
          backLabel={backLabel}
          onBack={onBack}
          onGo={onGo}
        />
      </>
    )
  } else if (current.key === "cluster" && cluster) {
    body = (
      <>
        <AdviceBox {...adviceProps} advice={stepAdvice("cluster", {})}>
          <PlumbClusterRecommendation members={clusterAllMembers} compact maxSimilarity={cluster.maxSimilarity} />
        </AdviceBox>
        <section aria-label={copy.stepYourAnswer} className={cn(BOX, "flex min-w-0 flex-col gap-3")}>
          <SectionTitle title={copy.stepYourAnswer} />
          <ClusterMembers
            members={clusterAllMembers}
            currentLeadId={leadId}
            decided={!!rationalizationDecision}
            onSelectLead={setSelectedLeadId}
            currentSubmissionId={submission.id}
          />
          <ClusterProfiles members={clusterAllMembers} currentSubmissionId={submission.id} tenant={tenant} />
          <ClusterDecision cluster={cluster} members={clusterAllMembers} decision={rationalizationDecision} leadId={leadId} onDecided={onClusterDecided} />
        </section>
        <StepButtons busy={busy} nextLabel={nextLabel} backLabel={backLabel} onSave={onGo} onBack={onBack} />
      </>
    )
  } else if (current.key === "governance") {
    body = (
      <>
        <AdviceBox
          {...adviceProps}
          advice={stepAdvice("governance", { fields: { applicable: governanceApplicableCount, drafted: draftedByPlumb } })}
        />
        <section aria-label={copy.stepYourAnswer} className={cn(BOX, "flex min-w-0 flex-col gap-3")}>
          <SectionTitle title={copy.stepYourAnswer} />
          <GovernanceCapturePanel
            submission={submission}
            assistantName={assistantName}
            byName={byName}
            byEmail={byEmail}
            busy={busy}
            setBusy={setBusy}
            onSaved={onGovernanceSaved}
            initialDraft={governanceDraft}
            saveRef={saveFieldsRef}
          />
        </section>
        <StepButtons
          busy={busy}
          nextLabel={nextLabel}
          backLabel={backLabel}
          onSave={async () => {
            if (saveFieldsRef.current) await saveFieldsRef.current()
            onGo()
          }}
          onBack={onBack}
        />
      </>
    )
  } else if (current.key === "disposition") {
    body = (
      <>
        <AdviceBox {...adviceProps} advice={decideLine ?? stepAdvice("disposition", {})} />
        <section aria-label={copy.stepYourAnswer} className={cn(BOX, "flex min-w-0 flex-col gap-4")}>
          <SectionTitle title={copy.stepYourAnswer} />
          <DispositionControls
            status={status}
            busy={busy}
            blockReason={blockReason || gateLine || undefined}
            neutralUntilChosen
            selfDecide={!!props.ownIdea && !!copy.ownIdeaLine}
            onApprove={onApprove}
            onRequestInfo={onRequestInfo}
            onReject={() => setConfirmReject(true)}
          />
          {/* Same words as the early Reject button; nothing saves until the reviewer confirms. */}
          <Dialog open={confirmReject} onOpenChange={setConfirmReject}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Reject</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Rejects the submission now — reversible until sign-off, the same as approving.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="destructive" size="sm" disabled={busy} onClick={() => { onReject(); setConfirmReject(false) }}>
                    Confirm reject
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmReject(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          {props.ownIdea && copy.ownIdeaLine && (
            <p data-review="own-idea" className="m-0 flex flex-wrap items-center gap-1.5 text-[13px] text-attention-foreground">
              <AlertTriangle className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
              {copy.ownIdeaLine}
            </p>
          )}
          {blockReason && (
            <p className="m-0 flex flex-wrap items-center gap-1.5 text-[13px] text-attention-foreground">
              <AlertTriangle className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
              {blockReason}
              <button type="button" className="ml-1 font-semibold text-primary hover:underline" onClick={() => onNavigateStep("cluster")}>
                {copy.stepBack.replace("{n}", "1")}
              </button>
            </p>
          )}
          {!blockReason && gateLine && gateStep && (
            <p data-review="approve-gate" className="m-0 flex flex-wrap items-center gap-1.5 text-[13px] text-attention-foreground">
              <AlertTriangle className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
              {gateLine}
              <button type="button" className="ml-1 font-semibold text-primary hover:underline" onClick={() => onNavigateStep(gateStep.key)}>
                {copy.stepBack.replace("{n}", String(gateStep.index))}
              </button>
            </p>
          )}
          <div className="space-y-2 border-t border-[var(--ks-limestone-dark)] pt-3">
            <Textarea id="comment-box" value={comment} onChange={(e) => onCommentChange(e.target.value)} placeholder="Write feedback to the submitter…" rows={2} />
            {copy.rvReasonHint && <p className="text-xs text-muted-foreground">{copy.rvReasonHint}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={draftDisabled} onClick={onDraftWithPlumb}>
                <PlumbMark className="mr-1.5 h-3.5 w-3.5" />Draft with {assistantName}
              </Button>
              <Button type="button" size="sm" disabled={sendDisabled} onClick={onSend}>
                Send &amp; request info
              </Button>
            </div>
          </div>
        </section>
        <StepButtons busy={busy} nextLabel={null} backLabel={backLabel} onBack={onBack} />
      </>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-[18px]">
      {recordSays[current.key] || attentionLine ? (
        <section data-review="record-says-panel" className={cn(BOX, "flex flex-col gap-3")}>
          <p data-review="record-says-label" className={LABEL}>
            {current.key === "rmf" ? copy.stepRecordSaysRmfLabel : copy.stepRecordSaysLabel}
          </p>
          {recordSays[current.key] ? (
            <p data-review="record-says" className="m-0 text-[14px] leading-[1.45] text-[var(--ks-ink-900)]">
              {recordSays[current.key]}
            </p>
          ) : null}
          {attentionLine ? (
            <div id={RISK_MISSING_ANCHOR} data-review="needs-attention" className="flex items-start gap-2.5 border border-[var(--ks-limestone-dark)] bg-[var(--ks-limestone)] px-3 py-2.5">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="mt-1 shrink-0">
                <path d="M5 0.5l4.5 4.5-4.5 4.5-4.5-4.5z" fill="var(--ks-amber)" />
              </svg>
              {missingList ? (
                <div className="text-[14px] leading-[1.45] text-[var(--ks-ink-900)]">
                  <p className="m-0"><strong>{copy.stepNeedsAttention}</strong></p>
                  <ul data-review="missing-steps" className="m-0 mt-1 list-disc space-y-0.5 pl-5">
                    {missingList.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : (
              <p className="m-0 text-[14px] leading-[1.45] text-[var(--ks-ink-900)]">
                {attentionLine.startsWith(copy.stepNeedsAttention) ? (
                  <>
                    <strong>{copy.stepNeedsAttention}</strong>
                    {attentionLine.slice(copy.stepNeedsAttention.length)}
                  </>
                ) : (
                  attentionLine
                )}
              </p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}
      <SimilarWorkAtIntake formData={submission.formData} tenant={tenant} />
      {body}
      {reading && onSkipToSteps ? (
        <div className="flex flex-wrap items-center gap-4 border border-[var(--ks-limestone-dark)] bg-white p-4">
          <div className="min-w-0 flex-1">
            <p className="m-0 text-[14.5px] font-semibold text-[var(--ks-ink-900)]">{copy.waitNoNeedTitle}</p>
            <p className="m-0 mt-0.5 text-[13px] text-[var(--ks-ink-700)]">{copy.waitNoNeedBody.replace("{assistant}", assistantName)}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onSkipToSteps}>
            {copy.waitReadSubmission}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
