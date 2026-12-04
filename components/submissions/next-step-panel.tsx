"use client"

// IB-4: the Next step panel on a cleared idea's record, "Choose a next step"
// (a side panel), "Update a step" (a dialog) and the next step history.
// Renders nothing unless `features.investmentBoard` is on (ES2) and the idea is
// approved. Who sees which button is lib/nextStepView.ts; the server decides
// again (lib/serverAccess.ts authorizeNextStep).

import Link from "next/link"
import { BOARD_HREF_TO_DECIDE } from "@/lib/investmentBoard"
import { cn } from "@/lib/utils"
import { useEffect, useId, useMemo, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getTenant } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig, TenantCopy } from "@/lib/tenant/types"
import {
  NEXT_STEP_TRACKS, getTrack, historyLine, ownerOptionLabel, sortOwners, helpFor, health, readNextStep, stepProgress, trackOf,
  type Health, type NextStep, type NextStepChange, type Person, type TrackId,
} from "@/lib/nextSteps"
import { canChoose, canSuggest, clearedLine, canUpdate, cameFrom, dayInStep, timelineOf, timelineStamps, type TimelineEntry } from "@/lib/nextStepView"
import { formatKeystoneDate } from "@/lib/dateFormat"
import type { Submission } from "@/lib/submissions"
import { getBusinessUnit } from "@/lib/reviewWorkflow"
import { shortBusinessUnitLabel } from "@/components/dashboard/command-center-data"
import { riskPillLabel } from "@/components/admin/decision-center"
import { computeRiskProfile } from "@/lib/riskProfile"
import { clearedDay } from "@/lib/investmentBoard"
import { getBureauSignoff } from "@/lib/bureauSignoff"
import type { NextStepAdviceResult } from "@/app/next-step-actions"
import { getNextStepAdvice } from "@/app/next-step-actions"
import { saveNextStepChange, type SaveNextStepResult } from "@/lib/nextStepClient"

export type NextStepViewer = { role: string; email?: string; name?: string }
type Props = {
  submission: Submission
  viewer: NextStepViewer
  tenant?: TenantConfig
  /** People the app already knows (the cached users). */
  people?: Person[]
  now?: string
  fetchAdvice?: (id: string) => Promise<NextStepAdviceResult>
  save?: (id: string, change: NextStepChange) => Promise<SaveNextStepResult>
}

export const HEALTH: Record<Health, { key: keyof TenantCopy; mark: string; cls: string }> = {
  on_track: { key: "nsHealthOnTrack", mark: "●", cls: "border-emerald-700 text-emerald-800" },
  at_risk: { key: "nsHealthAtRisk", mark: "▲", cls: "border-amber-700 text-amber-800" },
  blocked: { key: "nsHealthBlocked", mark: "■", cls: "border-red-700 text-red-800" },
  needs_call: { key: "nsHealthNeedsCall", mark: "?", cls: "border-blue-700 text-blue-800" },
  done: { key: "nsHealthDone", mark: "✓", cls: "border-emerald-700 text-emerald-800" },
  parked: { key: "nsHealthParked", mark: "‖", cls: "border-slate-500 text-slate-700" },
}
const BTN = "inline-flex min-h-[40px] items-center justify-center rounded border px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)] disabled:cursor-not-allowed disabled:opacity-50"
const PRIMARY = `${BTN} border-[var(--ks-ink-900)] bg-[var(--ks-ink-900)] text-white`
const SECONDARY = `${BTN} border-[var(--ks-limestone-dark)] bg-white text-[var(--ks-ink-900)]`
const FIELD = "w-full rounded border border-[var(--ks-limestone-dark)] bg-white px-2 py-2 text-sm"
const PANEL_PRIMARY = `${BTN} rounded-[5px] border-[var(--ks-active-blue-dark)] bg-[var(--ks-active-blue-dark)] text-white`
const LABEL = "m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"
/** "5 Nov": a date without the year, as the mock writes it. */
const shortDay = (iso: string) => formatKeystoneDate(iso).replace(/ \d{4}$/, "")
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "")

const fdText = (s: Submission, k: string) => String((s.formData as unknown as Record<string, unknown>)[k] ?? "").trim()

export function NextStepSection(props: Props) {
  const tenant = props.tenant ?? getTenant()
  if (tenant.features.investmentBoard !== true) return null
  return <Section {...props} tenant={tenant} />
}

function Section({ submission, viewer, tenant = getTenant(), people = [], now, fetchAdvice = getNextStepAdvice, save = saveNextStepChange }: Props & { tenant: TenantConfig }) {
  const copy = tenantCopy(tenant)
  const [saved, setSaved] = useState<NextStep | null>(null)
  const [mode, setMode] = useState<"choose" | "suggest" | "update" | null>(null)
  const [message, setMessage] = useState("")
  const [clock] = useState(() => now ?? new Date().toISOString())
  const sub = useMemo<Submission>(
    () => (saved ? { ...submission, formData: { ...(submission.formData as object), nextStep: saved } as unknown as Submission["formData"] } : submission),
    [submission, saved],
  )
  const track = trackOf(sub)
  if (track === null) return null
  const ns = readNextStep(sub)
  const h = health(sub, clock)!
  const hv = HEALTH[h]
  const day = dayInStep(sub, clock)
  const progress = stepProgress(sub)
  const admin = canChoose(viewer.role)
  const showUpdate = canUpdate(sub, viewer)
  const showSuggest = canSuggest(sub, viewer.role)
  const timeline = timelineOf(sub)
  const history = ns?.history ?? []
  const stamps = timelineStamps(sub)
  const setBy = ns?.decidedBy?.name && ns.decidedAt ? fill(copy.nsSetBy, { name: ns.decidedBy.name, date: shortDay(ns.decidedAt) }) : ""
  const whenText = (e: TimelineEntry, st?: { from: string | null; to: string | null }) => {
    if (e.state === "next") return e.key === "fielded" ? copy.nsWhenLeader : copy.nsWhenNotStarted
    if (!st?.from) return ""
    if (e.state === "current") return fill(copy.nsWhenFrom, { date: shortDay(st.from) })
    return st.to && e.key !== "submitted" && e.key !== "cleared" ? fill(copy.nsWhenRange, { from: shortDay(st.from), to: shortDay(st.to) }) : shortDay(st.from)
  }
  const labelFor = (k: string) => (k === "submitted" ? copy.nsTimelineSubmitted : k === "cleared" ? copy.nsTimelineCleared : getTrack(k as TrackId).label)

  const cf = cameFrom(sub)
  const measure = [fdText(sub, "metricsSummary"), fdText(sub, "successMetrics")].find(Boolean) ?? ""
  const boxes = [
    { title: copy.nsMeasuresTitle, body: measure || copy.nsMeasuresNone },
    // FIX-38: a To decide idea has no step yet, so no "Why" box.
    ...(track === "to_decide" ? [] : [{ title: fill(copy.nsWhyTitle, { step: getTrack(track).label }), body: ns?.reason?.trim() || copy.nsWhyNone }]),
    {
      title: copy.nsCameFromTitle,
      body: !cf ? copy.nsCameFromNone
        : cf.kind === "step" ? fill(copy.nsCameFromStep, { step: getTrack(cf.track).label, date: shortDay(cf.at) })
        : cf.at ? fill(copy.nsCameFromCleared, { date: shortDay(cf.at) }) : copy.nsCameFromNone,
    },
  ]

  const onSaved = (n: NextStep, msg: string) => { setSaved(n); setMessage(msg); setMode(null) }

  const cleared = clearedLine({ investmentBoard: tenant.features.investmentBoard, approved: true, track, role: viewer.role })
  return (
    <>
    {cleared.show && (
      <div data-testid="cleared-line" role="status" className="space-y-1">
        <p className="m-0 text-[15px] font-semibold text-[var(--ks-ink-900)]">
          {copy.rvTitle}
          {cleared.link && <>{" "}<Link href={BOARD_HREF_TO_DECIDE} className="text-[13px] font-semibold text-primary hover:underline">{copy.rvSeeBoard}</Link></>}
        </p>
        {viewer.role === "reviewer" && <p data-testid="cleared-body" className="m-0 text-sm text-[var(--ks-ink-700)]">{copy.rvBody}</p>}
      </div>
    )}
    <section data-testid="next-step-panel" aria-labelledby="ns-title" className="space-y-4 border border-[var(--ks-limestone-dark)] border-t-[3px] border-t-[var(--ks-active-blue-dark)] bg-white p-5">
      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-[220px] flex-[1_1_220px]">
          <p id="ns-title" data-ns="label" className={LABEL}>{copy.nsPanelTitle}</p>
          <h2 className="m-0 mt-1 font-heading text-[26px] font-black leading-tight text-[var(--ks-ink-900)]">{getTrack(track).label}</h2>
          {(day !== null || setBy) && (
            <p data-ns="day-line" className="m-0 text-[13px] text-[var(--ks-ink-700)]">
              {[day !== null ? fill(copy.nsDayInStep, { n: String(day) }) : "", setBy].filter(Boolean).join(" · ")}
            </p>
          )}
          {progress && <p data-testid="steps-done" className="m-0 text-[13px] text-[var(--ks-ink-700)]">{fill(copy.nsStepsDone, { done: String(progress.done), total: String(progress.total) })}</p>}
        </div>
        <div data-ns="health" className="flex-[1_1_160px]">
          <p data-ns="label" className={LABEL}>{copy.nsHealthLabel}</p>
          <span className={`mt-2 inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-sm font-semibold ${hv.cls}`}>
            <span aria-hidden="true">{hv.mark}</span>{copy[hv.key]}
          </span>
        </div>
        <div className="flex-[1_1_180px]">
          <p data-ns="label" className={LABEL}>{copy.nsOwner}</p>
          <p className="m-0 mt-1.5 text-[15px]">{ns?.owner?.name ?? copy.nsNoOwner}</p>
        </div>
        <div className="flex-[1_1_220px]">
          <p data-ns="label" className={LABEL}>{copy.nsNextMilestone}</p>
          <p className="m-0 mt-1.5 text-[15px]">{ns?.milestone ? `${ns.milestone.text} · ${formatKeystoneDate(`${ns.milestone.due}T12:00:00.000Z`)}` : copy.nsNoMilestone}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {admin && <button type="button" className={PANEL_PRIMARY} onClick={() => setMode("choose")}>{track === "to_decide" ? copy.nsChoose : copy.nsChange}</button>}
          {showUpdate && <button type="button" className={SECONDARY} onClick={() => setMode("update")}>{copy.nsUpdate}</button>}
          {showSuggest && <button type="button" className={SECONDARY} onClick={() => setMode("suggest")}>{copy.nsSuggest}</button>}
        </div>
      </div>
      {ns?.blocked && <p className="m-0 text-sm font-semibold text-red-800">{copy.nsBlockedPrefix} {ns.blocked.reason}</p>}
      <ol data-ns="step-strip" className="m-0 grid list-none grid-flow-col auto-cols-fr p-0" aria-label={copy.nsPanelTitle}>
        {timeline.map((e, i) => (
          <li key={`${e.key}-${i}`} data-state={e.state} aria-current={e.state === "current" ? "step" : undefined}
            className={cn("border-t-4 pr-2 pt-2", e.state === "past" ? "border-t-[var(--ks-ink-900)]" : e.state === "current" ? "border-t-[var(--ks-active-blue-dark)]" : "border-t-[var(--ks-limestone-dark)]")}>
            <div className={cn("text-[13px] font-semibold", e.state === "next" ? "text-[var(--ks-ink-500)]" : "text-[var(--ks-ink-900)]")}>{labelFor(e.key)}</div>
            <div data-ns="when" className="text-xs text-[var(--ks-ink-500)]">{whenText(e, stamps[i])}</div>
          </li>
        ))}
      </ol>
      <div data-ns="boxes" className="mt-1 grid grid-cols-1 gap-3 md:grid-cols-3">
        {boxes.map((b) => (
          <div key={b.title} data-ns="box" className="rounded-[5px] bg-[var(--ks-limestone)] px-3 py-2.5 text-[13px]">
            <strong>{b.title}</strong><br />{b.body}
          </div>
        ))}
      </div>
      {message && <p role="status" className="m-0 text-sm font-semibold text-emerald-800">{message}</p>}

      {(mode === "choose" || mode === "suggest") && (
        <ChoosePanel
          sub={sub} ns={ns} copy={copy} tenant={tenant} people={people} suggest={mode === "suggest"} viewer={viewer}
          fetchAdvice={fetchAdvice} save={save} onClose={() => setMode(null)} onSaved={onSaved}
        />
      )}
      {mode === "update" && ns && <UpdateDialog sub={sub} ns={ns} copy={copy} save={save} onClose={() => setMode(null)} onSaved={onSaved} />}
    </section>
    <section data-testid="next-step-history-panel" className="space-y-2 border border-[var(--ks-limestone-dark)] bg-white p-5">
      <h2 className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{copy.nsHistoryTitle}</h2>
      {history.length === 0 ? <p className="m-0 text-sm text-[var(--ks-ink-700)]">{copy.nsHistoryEmpty}</p> : (
        <ul data-testid="next-step-history" className="m-0 list-none p-0 text-[13px] leading-normal text-[var(--ks-ink-700)]">
          {history.map((e, i) => (
            <li key={i} className="border-t border-[var(--ks-limestone-dark)] py-2">
              <strong>{shortDay(e.at)}</strong> · {historyLine(e, copy) ?? `${getTrack(e.from ?? "to_decide").label} to ${getTrack(e.to).label}`} · {e.by.name}
              {e.reason ? <> · “{e.reason}”</> : null}
              {e.note ? <> · “{e.note}”</> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
    </>
  )
}

/** IB-5: the "Choose next step" button for the board's compare view. Opens the same panel as the idea record. Admin only; the server decides again. */
export function ChooseNextStepButton({ submission, viewer, tenant, people = [], fetchAdvice = getNextStepAdvice, save = saveNextStepChange, onSaved, label }: {
  submission: Submission; viewer: NextStepViewer; tenant: TenantConfig; people?: Person[]
  fetchAdvice?: Props["fetchAdvice"]; save?: Props["save"]; onSaved?: (id: string, n: NextStep) => void; label: string
}) {
  const copy = tenantCopy(tenant)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState("")
  if (!canChoose(viewer.role) || trackOf(submission) === null) return null
  return (
    <div>
      <button type="button" className={PRIMARY} onClick={() => setOpen(true)}>{label}</button>
      {message && <p role="status" className="mt-1 text-sm font-semibold text-emerald-800">{message}</p>}
      {open && (
        <ChoosePanel
          sub={submission} ns={readNextStep(submission)} copy={copy} tenant={tenant} people={people} suggest={false} viewer={viewer}
          fetchAdvice={fetchAdvice!} save={save!} onClose={() => setOpen(false)}
          onSaved={(n, msg) => { setMessage(msg); setOpen(false); onSaved?.(submission.id, n) }}
        />
      )}
    </div>
  )
}

type Common = { sub: Submission; copy: TenantCopy; save: NonNullable<Props["save"]>; onClose: () => void; onSaved: (n: NextStep, msg: string) => void }

function ChoosePanel({ sub, ns, copy, tenant, people, suggest, fetchAdvice, save, onClose, onSaved }: Common & {
  ns: NextStep | null; tenant: TenantConfig; people: Person[]; suggest: boolean; viewer: NextStepViewer
  fetchAdvice: NonNullable<Props["fetchAdvice"]>
}) {
  const uid = useId()
  const [advice, setAdvice] = useState<NextStepAdviceResult | "loading">("loading")
  const current = ns && ns.track !== "to_decide" ? ns.track : null
  const [pick, setPick] = useState<TrackId | null>(suggest ? null : current)
  const [owner, setOwner] = useState(ns?.owner?.email ?? "")
  const [mText, setMText] = useState(ns?.milestone?.text ?? "")
  const [mDue, setMDue] = useState(ns?.milestone?.due ?? "")
  const [reason, setReason] = useState("")
  const [revisit, setRevisit] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  // A different track starts with no milestone; coming back to the saved one restores it.
  const choose = (id: TrackId) => {
    setPick(id)
    const same = id === current
    setMText(same ? ns?.milestone?.text ?? "" : "")
    setMDue(same ? ns?.milestone?.due ?? "" : "")
  }

  useEffect(() => {
    let live = true
    fetchAdvice(sub.id).then((r) => {
      if (!live) return
      setAdvice(r)
      if (r.advice) setPick((p) => p ?? r.advice!.track)
    }).catch(() => { if (live) setAdvice({ advice: null, source: "none" }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub.id])

  const owners = useMemo(() => {
    const m = new Map<string, Person>()
    for (const p of [...(ns?.owner ? [ns.owner] : []), ...people]) m.set(p.email.toLowerCase(), p)
    return sortOwners([...m.values()], getBusinessUnit(sub))
  }, [people, ns?.owner, sub])
  const parked = pick === "on_hold" || pick === "stopped"
  const milestoneOk = (!mText.trim() && !mDue) || (!!mText.trim() && !!mDue)
  const ready = !!pick && !busy && (suggest || ((!parked || !!reason.trim()) && (pick !== "on_hold" || !!revisit) && milestoneOk))
  const sug = ns?.suggested
  const track = pick ? getTrack(pick) : null
  const ticked = current ? (ns?.stepsDone?.length ?? 0) : 0
  const clearsTicks = !suggest && !!pick && !!current && pick !== current && ticked > 0

  const day = clearedDay(sub)
  const signer = getBureauSignoff(sub)?.signedOffByName
  const clearedText = day ? (signer ? fill(copy.nsClearedBy, { date: day, name: signer }) : fill(copy.nsClearedOn, { date: day })) : ""

  const submit = async () => {
    if (!pick) return
    setBusy(true); setError("")
    const person = owners.find((p) => p.email === owner) ?? null
    const change: NextStepChange = suggest
      ? { type: "suggest", track: pick }
      : { type: "set_track", track: pick, owner: person, milestone: mText.trim() && mDue ? { text: mText.trim(), due: mDue } : null, reason: reason.trim(), revisitOn: pick === "on_hold" ? revisit : null }
    const r = await save(sub.id, change)
    setBusy(false)
    if (!r.ok) { setError(fill(copy.nsSaveFailed, { error: r.error })); return }
    const t = getTrack(pick).label
    onSaved(r.nextStep, suggest ? fill(copy.nsSuggestDone, { track: t }) : person ? fill(copy.nsSetDone, { track: t, owner: person.name }) : fill(copy.nsSetDoneNoOwner, { track: t }))
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="left-auto right-0 top-0 h-full max-w-[640px] translate-x-0 translate-y-0 content-start overflow-y-auto rounded-none px-8 py-7 shadow-none sm:rounded-none">
        <DialogHeader className="space-y-1 text-left">
          <p data-panel="eyebrow" className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ks-ink-500)]">{suggest ? copy.nsSuggest : copy.nsChoose}</p>
          <DialogTitle className="font-heading text-2xl font-black">{sub.formData.useCaseTitle || "Untitled idea"}</DialogTitle>
          <p data-panel="meta" className="m-0 text-[13px] text-[var(--ks-ink-500)]">{[shortBusinessUnitLabel(getBusinessUnit(sub)), riskPillLabel(computeRiskProfile(sub.formData).level), clearedText].filter(Boolean).join(" · ")}</p>
          <DialogDescription className="sr-only">{copy.nsPickTrack}</DialogDescription>
        </DialogHeader>

        <div data-testid="next-step-advice" className="flex gap-2.5 border border-[var(--ks-limestone-dark)] bg-[var(--ks-limestone)] px-3.5 py-3 text-[13px]">
          <svg width="12" height="20" viewBox="0 0 14 22" aria-hidden="true" className="mt-0.5 shrink-0"><line x1="7" y1="0" x2="7" y2="14" stroke="var(--ks-ink-900)" strokeWidth="1.5" /><path d="M2 14h10l-5 7z" fill="var(--ks-active-blue-dark)" /></svg>
          {advice === "loading" ? <p role="status" className="m-0">{copy.nsAdviceLoading}</p> : advice.advice ? (
            <div className="space-y-1">
              <p className="m-0"><strong>{fill(copy.nsAdviceLead, { title: advice.source !== "rule" ? copy.nsAdviceTitle : copy.nsAdviceTitleRule, track: getTrack(advice.advice.track).label })}</strong> {advice.advice.why}{" "}
                <span className="text-[var(--ks-ink-500)]">{advice.source === "rule" ? `${copy.nsAdviceRule}.` : ""}</span></p>
              {advice.advice.evidence.length > 0 && (
                <div><p className="m-0 text-xs">{copy.nsAdviceEvidence}</p><ul className="m-0 list-disc pl-5">{advice.advice.evidence.map((e) => <li key={e.name}>{e.name}</li>)}</ul><p className="m-0 mt-1 text-xs">{copy.ibSampleInventory}</p></div>
              )}
            </div>
          ) : <p className="m-0">{copy.nsAdviceNone}</p>}
        </div>
        {sug && <p className="text-sm">{fill(copy.nsSuggestedBy, { name: sug.by.name, track: getTrack(sug.track).label })}</p>}

        <div role="group" aria-label={copy.nsPickTrack} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {NEXT_STEP_TRACKS.filter((t) => t.id !== "to_decide").map((t) => (
            <button key={t.id} type="button" aria-pressed={pick === t.id} onClick={() => choose(t.id)}
              className={cn(SECONDARY, "h-auto flex-col items-start justify-start text-left", pick === t.id && "border-2 border-[var(--ks-active-blue)] bg-blue-50")}>
              <span className="text-left">{t.label}</span>{" "}<span className="text-left text-xs font-normal">{helpFor(t.id, tenant.nextStepHelp)}</span>
            </button>
          ))}
        </div>

        {track && !suggest && (
          <>
            <div className="border border-[var(--ks-limestone-dark)] px-3.5 py-3 text-[13px]">
              <p data-panel="steps-label" className="m-0 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ks-amber-dark)]">{fill(copy.nsStepsIn, { track: track.label })}</p>
              {track.steps.length === 0 ? <p className="m-0 mt-1.5">{copy.nsNoSteps}</p> : <ol className="m-0 mt-1.5 list-decimal pl-[18px] leading-[1.6] text-[var(--ks-ink-700)]">{track.steps.map((s) => <li key={s.key}>{s.label}</li>)}</ol>}
              <p data-panel="rule" className="m-0 mt-2"><strong>{copy.nsRulePrefix}</strong> {helpFor(track.id, tenant.nextStepHelp)}</p>
            </div>
            <div><label htmlFor={`${uid}-owner`} className="text-sm font-semibold">{copy.nsOwnerLabel}</label>
              <select id={`${uid}-owner`} className={FIELD} value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option value="">{copy.nsOwnerNone}</option>
                {owners.map((p) => <option key={p.email} value={p.email}>{ownerOptionLabel(p)}</option>)}
              </select></div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div><label htmlFor={`${uid}-mt`} className="text-sm font-semibold">{copy.nsMilestoneLabel}</label>
                <input id={`${uid}-mt`} type="text" className={FIELD} value={mText} onChange={(e) => setMText(e.target.value)} /></div>
              <div><label htmlFor={`${uid}-md`} className="text-sm font-semibold">{copy.nsMilestoneDue}</label>
                <input id={`${uid}-md`} type="date" className={FIELD} value={mDue} onChange={(e) => setMDue(e.target.value)} /></div>
            </div>
            <div><label htmlFor={`${uid}-r`} className="text-sm font-semibold">{copy.nsReasonLabel}</label>
              <textarea id={`${uid}-r`} className={FIELD} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            {pick === "on_hold" && (
              <div><label htmlFor={`${uid}-rv`} className="text-sm font-semibold">{copy.nsRevisitLabel}</label>
                <input id={`${uid}-rv`} type="date" className={FIELD} value={revisit} onChange={(e) => setRevisit(e.target.value)} /></div>
            )}
          </>
        )}

        {clearsTicks && <p role="status" data-testid="change-clears" className="text-sm font-semibold text-amber-800">{fill(copy.nsChangeClears, { n: String(ticked) })}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={!ready} onClick={submit}>{busy ? copy.nsSaving : suggest ? copy.nsSendSuggestion : copy.nsSet}</button>
          <button type="button" className="text-sm text-[var(--ks-ink-700)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]" onClick={onClose}>{copy.nsCancel}</button>
          {!suggest && <span className="ml-auto text-xs text-[var(--ks-ink-500)]">{copy.nsKept}</span>}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function UpdateDialog({ sub, ns, copy, save, onClose, onSaved }: Common & { ns: NextStep }) {
  const uid = useId()
  const track = getTrack(ns.track)
  const [done, setDone] = useState<string[]>(ns.stepsDone ?? [])
  const [mText, setMText] = useState(ns.milestone?.text ?? "")
  const [mDue, setMDue] = useState(ns.milestone?.due ?? "")
  const [blocked, setBlocked] = useState(!!ns.blocked)
  const [bReason, setBReason] = useState(ns.blocked?.reason ?? "")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const milestoneOk = (!mText.trim() && !mDue) || (!!mText.trim() && !!mDue)
  const ready = !busy && milestoneOk && (!blocked || !!bReason.trim())

  const submit = async () => {
    setBusy(true); setError("")
    const change: NextStepChange = {
      type: "update",
      stepsDone: done,
      milestone: mText.trim() && mDue ? { text: mText.trim(), due: mDue } : null,
      ...(blocked ? { blocked: { reason: bReason.trim() } } : ns.blocked ? { blocked: null } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    }
    const r = await save(sub.id, change)
    setBusy(false)
    if (!r.ok) { setError(fill(copy.nsSaveFailed, { error: r.error })); return }
    onSaved(r.nextStep, copy.nsUpdateDone)
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-full overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{copy.nsUpdateTitle}</DialogTitle>
          <DialogDescription>{track.label}</DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-1 text-sm">
          <legend className="font-semibold">{copy.nsStepsDoneLabel}</legend>
          {track.steps.map((s) => (
            <div key={s.key} className="flex items-start gap-2">
              <input id={`${uid}-${s.key}`} type="checkbox" className="mt-1 h-4 w-4" checked={done.includes(s.key)}
                onChange={(e) => setDone((d) => (e.target.checked ? [...d, s.key] : d.filter((k) => k !== s.key)))} />
              <label htmlFor={`${uid}-${s.key}`}>{s.label}</label>
            </div>
          ))}
        </fieldset>
        <div className="grid gap-2 sm:grid-cols-2">
          <div><label htmlFor={`${uid}-mt`} className="text-sm font-semibold">{copy.nsMilestoneLabel}</label>
            <input id={`${uid}-mt`} type="text" className={FIELD} value={mText} onChange={(e) => setMText(e.target.value)} /></div>
          <div><label htmlFor={`${uid}-md`} className="text-sm font-semibold">{copy.nsMilestoneDue}</label>
            <input id={`${uid}-md`} type="date" className={FIELD} value={mDue} onChange={(e) => setMDue(e.target.value)} /></div>
        </div>
        <div className="flex items-start gap-2 text-sm">
          <input id={`${uid}-b`} type="checkbox" className="mt-1 h-4 w-4" checked={blocked} onChange={(e) => setBlocked(e.target.checked)} />
          <label htmlFor={`${uid}-b`}>{copy.nsBlockedLabel}</label>
        </div>
        {blocked && (
          <div><label htmlFor={`${uid}-br`} className="text-sm font-semibold">{copy.nsBlockedReasonLabel}</label>
            <input id={`${uid}-br`} type="text" className={FIELD} value={bReason} onChange={(e) => setBReason(e.target.value)} /></div>
        )}
        <div><label htmlFor={`${uid}-n`} className="text-sm font-semibold">{copy.nsNoteLabel}</label>
          <textarea id={`${uid}-n`} className={FIELD} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={!ready} onClick={submit}>{busy ? copy.nsSaving : copy.nsSaveUpdate}</button>
          <button type="button" className={SECONDARY} onClick={onClose}>{copy.nsCancel}</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
