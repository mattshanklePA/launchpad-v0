"use client"

// IB-5: the Decision Center as the investment board (Board, Compare and decide,
// Status). Rendered by app/decisions/page.tsx only where `features.investmentBoard`
// is on (ES2). `submissions` must already be the cleared ideas the viewer may see
// (decisionCenterCandidates); this component does not re-scope.

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { DecisionCenter, fmt, prettyEnum } from "@/components/admin/decision-center"
import { computeRiskProfile } from "@/lib/riskProfile"
import { determineHighImpact } from "@/lib/highImpactDetermination"
import { SquareTag, useCockpitBand, type SquareTagTone } from "@/components/cockpit"
import { HEALTH, ChooseNextStepButton, type NextStepViewer } from "@/components/submissions/next-step-panel"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig } from "@/lib/tenant/types"
import { getTenant } from "@/lib/tenant"
import type { Submission } from "@/lib/submissions"
import type { RiskLevel } from "@/lib/riskProfile"
import { businessUnitLabel, getBusinessUnit } from "@/lib/reviewWorkflow"
import { shortBusinessUnitLabel } from "@/components/dashboard/command-center-data"
import { riskPillLabel } from "@/components/admin/decision-center"
import {
  boardCounts, getTrack, health, readNextStep, todayInDisplayZone, trackOf,
  type Health, type NextStep, type Person, type TrackId,
} from "@/lib/nextSteps"
import { dayInStep } from "@/lib/nextStepView"
import { adviseNextStep, inventoryMatches } from "@/lib/nextStepAdvice"
import {
  filterBoard, groupByPhase, trackCounts, needsAttention, officeRows, officeTotals, officeCsv,
  medianDaysInStep, estimatedCost, clearedDay, riskOf, NOT_GIVEN, boardTileNotes, statusSummary, weekOfLabel, shortDate, type BoardFilters,
} from "@/lib/investmentBoard"
import { generateStatusPDF, type StatusPdfInput } from "@/lib/statusPdf"
import type { NextStepAdviceResult } from "@/app/next-step-actions"
import { getNextStepAdvice } from "@/app/next-step-actions"

type Tab = "board" | "compare" | "status"
type Props = {
  submissions: Submission[]
  viewer: NextStepViewer
  /** IB-6: filters a link from home, a review, the report or My work asks for. */
  initialFilters?: BoardFilters
  tenant?: TenantConfig
  people?: Person[]
  now?: string
  fetchAdvice?: (id: string) => Promise<NextStepAdviceResult>
  save?: Parameters<typeof ChooseNextStepButton>[0]["save"]
  /** Called with the CSV text; the default downloads it as a file. */
  onDownload?: (csv: string, filename: string) => void
  /** FIX-29: called with the Status tab's content; the default downloads it as a PDF. */
  onDownloadPdf?: (input: StatusPdfInput) => void
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "")
const BOX = "border border-[var(--ks-limestone-dark)] bg-white"
const FIELD = "rounded border border-[var(--ks-limestone-dark)] bg-white px-2 py-1.5 text-sm"
const RISKS: RiskLevel[] = ["low", "medium", "high", "unknown"]
const HEALTHS: Health[] = ["needs_call", "on_track", "at_risk", "blocked", "done", "parked"]

// FIX-29: as in docs/design/board/Board.dc.html, every column in a phase is
// flex 1 1 0 (equal shares, empty or not, no fixed narrow width), the phases
// share the board 1, 3, 2, 2, and the board scrolls sideways inside its own area.
export const COLUMN_GAP = 8
export const PHASE_GROW: Record<string, number> = { decide: 1, find: 3, get: 2, prove: 2 }
// FIX-32: the board fills the width it is given; it only scrolls sideways when a
// column would fall under MIN_COLUMN_WIDTH (8 columns, 4 gaps inside phases, 3 between).
export const MIN_COLUMN_WIDTH = 120
export const PHASE_GAP = 12
export const BOARD_MIN_WIDTH = 8 * MIN_COLUMN_WIDTH + 4 * COLUMN_GAP + 3 * PHASE_GAP

const HEALTH_TONE: Record<Health, SquareTagTone> = {
  on_track: "healthy", at_risk: "attention", blocked: "alert", needs_call: "neutral", done: "healthy", parked: "neutral",
}

function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function InvestmentBoard({ submissions, viewer, initialFilters, tenant = getTenant(), people, now, fetchAdvice = getNextStepAdvice, save, onDownload = downloadCsv, onDownloadPdf }: Props) {
  const copy = tenantCopy(tenant)
  const [clock] = useState(() => now ?? new Date().toISOString())
  const [tab, setTab] = useState<Tab>("board")
  const [filters, setFilters] = useState<BoardFilters>(initialFilters ?? {})
  const [saved, setSaved] = useState<Record<string, NextStep>>({})

  // A next step saved from the compare view shows on the board straight away.
  const ideas = useMemo(
    () => submissions.map((s) => (saved[s.id] ? ({ ...s, formData: { ...(s.formData as object), nextStep: saved[s.id] } } as unknown as Submission) : s)),
    [submissions, saved],
  )
  const offices = useMemo(() => [...new Set(ideas.map(getBusinessUnit))].sort(), [ideas])
  const set = <K extends keyof BoardFilters>(k: K, v: BoardFilters[K] | "") => setFilters((f) => ({ ...f, [k]: v === "" ? undefined : v }))

  const tabs: { id: Tab; label: string }[] = [
    { id: "board", label: copy.ibTabBoard },
    { id: "compare", label: copy.ibTabCompare },
    { id: "status", label: copy.ibTabStatus },
  ]

  const summary = useMemo(() => statusSummary(ideas, clock), [ideas, clock])
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : fill(many, { n: String(n) }))
  const waiting = boardCounts(ideas, clock).waiting
  const inBand = useCockpitBand(
    tab === "compare"
      ? {
          eyebrow: copy.ibCmpEyebrow,
          title: waiting === 0 ? copy.ibCmpTitleNone : plural(waiting, copy.ibCmpTitleOne, copy.ibCmpTitle),
        }
    : tab === "status"
      ? {
          eyebrow: fill(copy.ibStatusEyebrow, { week: weekOfLabel(clock) }),
          title: copy.ibStatusTitle,
          subtitle: [
            plural(summary.cleared, copy.ibStatusClearedOne, copy.ibStatusClearedMany),
            plural(summary.withOwner, copy.ibStatusOwnerOne, copy.ibStatusOwnerMany),
            plural(summary.attention, copy.ibStatusAttnOne, copy.ibStatusAttnMany),
          ].join(" "),
        }
      : { eyebrow: copy.ibEyebrow, title: copy.ibTitle, subtitle: `${copy.ibHeadline}. ${copy.ibSubline}` },
  )

  return (
    <div className="space-y-5">
      {!inBand && (
        <div>
          <h1 className="font-heading text-2xl font-bold text-[var(--ks-ink-900)]">{copy.ibTitle}</h1>
          <p className="text-sm text-[var(--ks-ink-700)]">{copy.ibHeadline}. {copy.ibSubline}</p>
        </div>
      )}
      <div role="tablist" data-testid="board-tabs" aria-label={copy.ibTabsLabel} className={`flex gap-1 border-b border-[var(--ks-limestone-dark)] ${WIDE_AREA}`}>
        {tabs.map((t) => (
          <button
            key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)] ${tab === t.id ? "border-b-2 border-[var(--ks-ink-900)] text-[var(--ks-ink-900)]" : "text-[var(--ks-ink-700)]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "board" && <BoardTab ideas={ideas} offices={offices} filters={filters} set={set} clearLink={() => setFilters((f) => ({ ...f, track: undefined, group: undefined }))} clock={clock} copy={copy} tenant={tenant} onCompare={() => setTab("compare")} />}
      {tab === "compare" && (
        <CompareTab
          ideas={ideas} clock={clock} viewer={viewer} tenant={tenant} people={people} copy={copy}
          fetchAdvice={fetchAdvice} save={save} onSaved={(id, n) => setSaved((m) => ({ ...m, [id]: n }))}
        />
      )}
      {tab === "status" && (
        <StatusTab
          ideas={ideas} clock={clock} copy={copy} onDownload={onDownload} onDownloadPdf={onDownloadPdf ?? ((i) => generateStatusPDF(i, clock))}
          onOpenTrack={(track) => { setFilters({ track }); setTab("board") }}
        />
      )}
    </div>
  )
}

type Copy = ReturnType<typeof tenantCopy>

// FIX-33/34: the wide area shared by the Board tab and the tab row, so their left and right edges line up.
// The tab row stays wide on all three tabs so it does not jump sideways when switching tabs.
const WIDE_AREA = "relative left-1/2 w-[min(1440px,calc(100vw-48px))] -translate-x-1/2 md:w-[min(1440px,calc(100vw-80px))]"

function BoardTab({ ideas, offices, filters, set, clearLink, clock, copy, tenant, onCompare }: {
  ideas: Submission[]; offices: string[]; filters: BoardFilters
  set: <K extends keyof BoardFilters>(k: K, v: BoardFilters[K] | "") => void; clearLink: () => void; clock: string; copy: Copy
  tenant: TenantConfig; onCompare: () => void
}) {
  const counts = boardCounts(ideas, clock)
  const notes = boardTileNotes(ideas, clock)
  const shown = filterBoard(ideas, filters, clock)
  const { phases, parked } = groupByPhase(shown, clock)
  // Plumb's suggestion for each idea waiting in To decide (the rule's pick, checked against the inventory).
  const plumb = useMemo(() => {
    const m = new Map<string, TrackId>()
    for (const s of ideas) if (trackOf(s) === "to_decide") m.set(s.id, adviseNextStep(s, tenant, ideas).track)
    return m
  }, [ideas, tenant])
  const matchCount = Array.from(plumb.values()).filter((t) => t === "use_what_we_have").length
  const adviceText =
    matchCount > 0 ? (matchCount === 1 ? copy.ibAdviceMatchOne : fill(copy.ibAdviceMatch, { n: String(matchCount) }))
    : plumb.size > 0 ? (plumb.size === 1 ? copy.ibAdviceWaitingOne : fill(copy.ibAdviceWaiting, { n: String(plumb.size) }))
    : copy.ibAdviceNoneWaiting
  const n = (v: number, one: string, many: string) => (v === 1 ? one : fill(many, { n: String(v) }))
  const measures = [
    {
      label: copy.ibMeasureWaiting, value: counts.waiting, color: "text-[var(--ks-amber-dark)]",
      note: notes.oldestWaitingDays === null ? copy.ibNoteWaitingNone : n(notes.oldestWaitingDays, copy.ibNoteWaitingOne, copy.ibNoteWaiting),
    },
    { label: copy.ibMeasureRisk, value: counts.atRiskOrBlocked, color: "text-[var(--ks-alert)]", note: n(notes.withNextStep, copy.ibNoteRiskOne, copy.ibNoteRisk) },
    { label: copy.ibMeasureMedian, value: counts.medianDaysToFirstTrack ?? copy.ibNoneYet, color: "text-[var(--ks-ink-900)]", note: copy.ibNoteMedian },
    {
      label: copy.ibMeasureFielded, value: counts.fielded, color: "text-[var(--ks-on-track)]",
      note: notes.medianDaysToFielded === null ? copy.ibNoteFieldedNone : n(notes.medianDaysToFielded, copy.ibNoteFieldedOne, copy.ibNoteFielded),
    },
  ]
  const select = (id: string, label: string, value: string | undefined, all: string, options: { value: string; label: string }[], onChange: (v: string) => void) => (
    <label htmlFor={id} className="flex items-center gap-1.5 text-[13px] text-[var(--ks-ink-700)]">
      {label}
      <select id={id} className={FIELD} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )

  return (
    // FIX-33: as the mock's board (max-width 1440), the Board tab may be wider than the page column:
    // up to 1440px, or the window less the page side margins. The column is centered, so a centered breakout works.
    <div data-testid="board-wide" className={`space-y-4 ${WIDE_AREA}`}>
      <dl data-testid="board-measures" className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {measures.map((m, i) => (
          <div key={m.label} className="rounded-lg border border-[var(--ks-limestone)] bg-white p-4">
            <dt className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-500)]">
              <span>{String(i + 1).padStart(2, "0")}</span> · {m.label}
            </dt>
            <dd data-tile="value" className={`m-0 mt-1.5 font-heading text-[34px] font-black leading-tight ${m.color}`}>{m.value}</dd>
            <dd data-tile="note" className="m-0 text-[13px] text-[var(--ks-ink-700)]">{m.note}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        {select("ib-office", copy.ibFilterOffice, filters.office, copy.ibFilterAllOffices, offices.map((o) => ({ value: o, label: businessUnitLabel(o) })), (v) => set("office", v))}
        {select("ib-risk", copy.ibFilterRisk, filters.risk, copy.ibFilterAny, RISKS.map((r) => ({ value: r, label: riskPillLabel(r) })), (v) => set("risk", v as RiskLevel | ""))}
        {select("ib-health", copy.ibFilterHealth, filters.health, copy.ibFilterAny, HEALTHS.map((h) => ({ value: h, label: copy[HEALTH[h].key] })), (v) => set("health", v as Health | ""))}
        {(filters.track || filters.group) && (
          <span className="flex items-center gap-2 self-center text-sm">
            <span className="font-semibold">
              {fill(copy.ibShowing, { label: filters.track ? getTrack(filters.track).label : filters.group === "find" ? copy.rpFind : copy.rpGet })}
            </span>
            <button type="button" onClick={clearLink}
              className="rounded border border-[var(--ks-limestone-dark)] bg-white px-2 py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]">
              {copy.ibShowAll}
            </button>
          </span>
        )}
        <button type="button" onClick={onCompare}
          className="ml-auto rounded border border-[var(--ks-active-blue-dark)] bg-[var(--ks-active-blue-dark)] px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]">
          {copy.ibCompareButton}
        </button>
      </div>

      <div data-testid="board-scroll" className="overflow-x-auto pb-2">
        <div className="flex" style={{ minWidth: BOARD_MIN_WIDTH, gap: PHASE_GAP }}>
          {phases.map((p) => {
            return (
            <section key={p.phase} aria-label={p.heading} data-phase={p.phase} style={{ flexGrow: PHASE_GROW[p.phase] ?? 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }} className="space-y-2">
              <h2 className="mb-2 border-b-2 border-[var(--ks-ink-900)] pb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-500)]">{p.heading}</h2>
              <div className="flex items-start" style={{ gap: COLUMN_GAP }}>
                {p.columns.map((c) => (
                  <Column key={c.track.id} track={c.track} count={c.count} ideas={c.ideas} clock={clock} copy={copy} plumb={plumb} />
                ))}
              </div>
            </section>
            )
          })}
        </div>
      </div>

      <div data-testid="board-strip" aria-label={copy.ibStrip} className="mt-4 flex flex-wrap gap-3 text-[13px]">
        {parked.map((c) => (
          <details key={c.track.id} data-strip={c.track.id} className="min-w-[260px] flex-[1_1_300px] rounded-lg border border-dashed border-[var(--ks-limestone-dark)] bg-white px-4 py-3">
            <summary className="cursor-pointer">
              <strong>{c.track.id === "on_hold" ? copy.ibStripHold : copy.ibStripStop} · <span data-testid={`count-${c.track.id}`}>{c.count}</span></strong>{" "}
              <span className="text-[var(--ks-ink-500)]">{c.track.id === "on_hold" ? copy.ibStripHoldLine : copy.ibStripStopLine}</span>
            </summary>
            <ul className="mt-2 space-y-1">
              {c.ideas.map((s) => <li key={s.id}><Link href={`/submissions/${s.id}`} className="text-[var(--ks-active-blue-dark)] hover:underline">{s.formData.useCaseTitle || "Untitled idea"}</Link></li>)}
            </ul>
          </details>
        ))}
        <div data-testid="board-advice" className="flex min-w-[300px] flex-[2_1_400px] items-start gap-2.5 rounded-lg border border-l-0 border-[var(--ks-limestone)] bg-white px-4 py-3">
          <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="shrink-0"><line x1="7" y1="0" x2="7" y2="14" stroke="var(--ks-ink-900)" strokeWidth="1.5" /><path d="M2 14h10l-5 7z" fill="var(--ks-active-blue-dark)" /></svg>
          <span><strong>{copy.ibAdvicePrefix}</strong> {adviceText}</span>
        </div>
      </div>
      {shown.length === 0 && <p className="text-sm">{copy.ibBoardEmpty}</p>}
    </div>
  )
}

const FOLD = 5

function Column({ track, count, ideas, clock, copy, plumb }: { track: ReturnType<typeof getTrack>; count: number; ideas: Submission[]; clock: string; copy: Copy; plumb: Map<string, TrackId> }) {
  const [open, setOpen] = useState(false)
  // Oldest first: the idea that has waited longest in its step leads.
  const sorted = useMemo(() => {
    const at = (s: Submission) => Date.parse(readNextStep(s)?.decidedAt ?? "") || 0
    return [...ideas].sort((a, b) => at(a) - at(b))
  }, [ideas])
  const rest = sorted.length - FOLD
  const visible = open || rest <= 0 ? sorted : sorted.slice(0, FOLD)
  const linkCls = "text-sm font-semibold text-[var(--ks-active-blue-dark)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]"
  return (
    <div data-track={track.id} data-well="true" data-empty={count === 0 ? "true" : undefined} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }} className="rounded-lg bg-[var(--ks-limestone)] p-2.5">
      <div data-column-head className="mb-2 flex items-baseline justify-between gap-1">
        <h3 className="m-0 min-w-0 break-words font-heading text-sm font-bold" title={track.label}>{track.label}</h3>
        <span data-testid={`count-${track.id}`} className="shrink-0 font-mono text-xs text-[var(--ks-ink-700)]">{count}</span>
      </div>
      <div className="flex flex-col gap-2">
        {visible.map((s) => <Card key={s.id} s={s} clock={clock} copy={copy} plumbTrack={plumb.get(s.id) ?? null} />)}
        {rest > 0 && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`${linkCls} text-left`}>
            {open ? copy.ibShowFewer : fill(copy.ibShowMore, { n: String(rest) })}
          </button>
        )}
      </div>
    </div>
  )
}

function Card({ s, clock, copy, plumbTrack }: { s: Submission; clock: string; copy: Copy; plumbTrack: TrackId | null }) {
  const h = health(s, clock)!
  const ns = readNextStep(s)
  const day = dayInStep(s, clock)
  const track = trackOf(s)
  const title = s.formData.useCaseTitle || "Untitled idea"
  const toDecide = track === "to_decide"
  const line2 = [shortBusinessUnitLabel(getBusinessUnit(s)), riskPillLabel(riskOf(s))].join(" · ")
  const statusWord = copy[HEALTH[h].key]
  const days = track === "fielded" ? copy.ibCardInUse : day === null ? null : day === 1 ? copy.ibCardDayOne : fill(copy.ibCardDay, { n: String(day) })
  // The last line: the next thing. To decide leads with a person's suggestion, else Plumb's; elsewhere what blocks it, else the next milestone.
  let next: string | null = null
  if (toDecide) {
    next = ns?.suggested ? `${fill(copy.ibSuggestedBy, { name: ns.suggested.by.name })} ${getTrack(ns.suggested.track).label}`
      : plumbTrack ? fill(copy.ibPlumbNext, { track: getTrack(plumbTrack).label }) : null
  } else if (ns?.blocked) next = ns.blocked.reason
  else if (ns?.milestone) next = fill(ns.milestone.due < todayInDisplayZone(clock) ? copy.ibMilestoneOverdue : copy.ibMilestoneDue, { text: ns.milestone.text, date: shortDate(ns.milestone.due) })
  else if (track !== "fielded") next = copy.ibNoMilestone
  const name = [title, line2, statusWord, days, next].filter(Boolean).join(". ")
  return (
    <Link href={`/submissions/${s.id}`} data-testid="board-card" aria-label={name} className="block break-words rounded-[5px] border border-[var(--ks-limestone-dark)] bg-white p-2.5 text-xs hover:border-[var(--ks-ink-900)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]">
      <p data-card="title" title={title} className="m-0 line-clamp-3 text-[13px] font-semibold leading-snug">{title}</p>
      <p data-card="office-risk" className="m-0 mt-0.5 truncate text-[var(--ks-ink-500)]">{line2}</p>
      <p data-card="health-day" className="m-0 mt-2 flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
        <SquareTag tone={HEALTH_TONE[h]} className="min-w-0 max-w-full whitespace-normal break-words uppercase">{statusWord}</SquareTag>
        {days && <span className="min-w-0 text-xs text-[var(--ks-ink-700)]">{days}</span>}
      </p>
      {next && <p data-card="next" className="m-0 mt-1 text-xs text-[var(--ks-ink-700)]">{next}</p>}
    </Link>
  )
}

function AdviceCell({ id, fetchAdvice, copy }: { id: string; fetchAdvice: (id: string) => Promise<NextStepAdviceResult>; copy: Copy }) {
  const [r, setR] = useState<NextStepAdviceResult | "loading">("loading")
  useEffect(() => {
    let live = true
    fetchAdvice(id).then((x) => { if (live) setR(x) }).catch(() => { if (live) setR({ advice: null, source: "none" }) })
    return () => { live = false }
  }, [id, fetchAdvice])
  if (r === "loading") return <span role="status">{copy.ibAdviceLoading}</span>
  if (!r.advice) return <span>{copy.ibAdviceNone}</span>
  return (
    <span>
      <span className="font-semibold">{getTrack(r.advice.track).label}</span>
      <span className="block">{r.advice.why}</span>
      <span className="block text-xs font-semibold">{r.source === "rule" ? copy.ibAdviceRule : copy.ibAdviceAssistant}</span>
    </span>
  )
}

function CompareTab({ ideas, clock, viewer, tenant, people, copy, fetchAdvice, save, onSaved }: {
  ideas: Submission[]; clock: string; viewer: NextStepViewer; tenant: TenantConfig; people?: Person[]; copy: Copy
  fetchAdvice: (id: string) => Promise<NextStepAdviceResult>; save: Props["save"]; onSaved: (id: string, n: NextStep) => void
}) {
  // FIX-18: the next step each idea is on, and its owner, stay first.
  const leadRows = [
    {
      label: copy.nsPanelTitle,
      render: (s: Submission) => {
        const t = trackOf(s)
        const h = health(s, clock)
        return t && h ? <span>{getTrack(t).label} · {copy[HEALTH[h].key]}</span> : <span>{copy.ibNoneYet}</span>
      },
    },
    { label: copy.nsOwner, render: (s: Submission) => <span>{readNextStep(s)?.owner?.name ?? copy.nsNoOwner}</span> },
  ]
  const extraRows = [
    {
      label: copy.ibRowHave,
      render: (s: Submission) => {
        const m = inventoryMatches(s, tenant)
        return m.length === 0 ? <span>{copy.ibRowHaveNone}</span> : (
          <>
            <ul className="list-disc pl-4">{m.slice(0, 3).map((x) => <li key={x.name}>{x.name}</li>)}</ul>
            <p className="text-xs text-[var(--ks-ink-700)]">{copy.ibSampleInventory}</p>
          </>
        )
      },
    },
    {
      label: copy.ibRowCost,
      render: (s: Submission) => {
        const cost = estimatedCost(s)
        return cost === NOT_GIVEN ? <span>{cost}</span> : (
          <>
            <span>{cost}</span>
            <p className="text-xs text-[var(--ks-ink-700)]">{copy.ibSampleCost}</p>
          </>
        )
      },
    },
    { label: copy.ibRowAdvice, render: (s: Submission) => <AdviceCell id={s.id} fetchAdvice={fetchAdvice} copy={copy} /> },
  ]
  // FIX-30: ES2 value rows: regular grey text, and "Not given" where empty (never a long dash).
  const plain = (label: string, value: (s: Submission) => string | undefined) => ({
    label,
    render: (s: Submission) => { const v = prettyEnum(value(s)); return <span>{v === "—" ? NOT_GIVEN : v}</span> },
  })
  const riskReason = (s: Submission): string => {
    const f = s.formData
    const r = computeRiskProfile(f)
    if (r.level === "unknown") return copy.ibCmpRiskUnknown
    if (f.aiModelSourcing === "foreign") return copy.ibCmpRiskHighSource
    if (f.aiModelSourcing === "unknown") return copy.ibCmpRiskHighSourceUnknown
    if (r.level === "high") return copy.ibCmpRiskHighNoReview
    if (r.level === "medium") return f.aiDecisionalImpact === "yes" ? copy.ibCmpRiskMediumDecision : copy.ibCmpRiskMediumData
    return copy.ibCmpRiskLow
  }
  const rows = [
    ...leadRows,
    { label: copy.ibCmpRowRisk, render: (s: Submission) => <span>{riskReason(s)}</span> },
    { label: copy.ibCmpRowHighImpact, render: (s: Submission) => <span>{determineHighImpact(s.formData, tenant).recommendation === "yes" ? copy.ibCmpYes : copy.ibCmpNo}</span> },
    plain("Users", (s) => s.formData.impactedUsersCount),
    plain("Time saved", (s) => s.formData.userTimeSavings),
    plain("Cost saved", (s) => s.formData.costSavings),
    {
      label: copy.ibCmpRowPriority,
      render: (s: Submission) => <span>{s.formData.alignmentSummary || s.formData.relevantOkrs ? fmt(s.formData.alignmentSummary || s.formData.relevantOkrs) : copy.portfolioNoPriority}</span>,
    },
    ...extraRows,
  ]
  const advicePanel = (shown: Submission[]) => (
    <section data-testid="compare-advice" className="flex gap-3.5 border border-[var(--ks-limestone-dark)] bg-white px-5 py-4">
      <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="mt-0.5 shrink-0"><line x1="7" y1="0" x2="7" y2="14" stroke="var(--ks-ink-900)" strokeWidth="1.5" /><path d="M2 14h10l-5 7z" fill="var(--ks-active-blue-dark)" /></svg>
      <div>
        <h2 className="m-0 mb-1.5 font-heading text-base font-bold">{fill(copy.ibCmpAdviceTitle, { n: String(shown.length) })}</h2>
        <ul className="m-0 list-none p-0 text-sm leading-6 text-[var(--ks-ink-700)]">
          {shown.map((s) => {
            const a = adviseNextStep(s, tenant, ideas)
            return <li key={s.id}><strong>{s.formData.useCaseTitle || "Untitled idea"}:</strong> {getTrack(a.track).label}. {a.why}</li>
          })}
        </ul>
        <p className="m-0 mt-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--ks-ink-500)]">{copy.ibCmpAdviceTag}</p>
      </div>
    </section>
  )
  return (
    <DecisionCenter
      submissions={ideas}
      comparisonExtras={{
        table: {
          corner: copy.ibCmpCorner,
          subhead: (s) => fill(copy.ibCmpCleared, { office: shortBusinessUnitLabel(getBusinessUnit(s)), date: clearedDay(s) ?? "" }).replace(/ cleared $/, ""),
          rows, callLabel: copy.ibCmpRowCall, below: advicePanel,
        },
        footer: (s) => (
          <ChooseNextStepButton
            submission={s} viewer={viewer} tenant={tenant} people={people} fetchAdvice={fetchAdvice} save={save}
            onSaved={onSaved} label={copy.ibChooseNext}
          />
        ),
      }}
    />
  )
}

const BAR: Partial<Record<TrackId, { tone: string; cls: string }>> = {
  to_decide: { tone: "attention", cls: "bg-[var(--ks-amber-dark)]" },
  pilot: { tone: "info", cls: "bg-[var(--ks-active-blue-dark)]" },
  fielded: { tone: "healthy", cls: "bg-[var(--ks-on-track)]" },
  on_hold: { tone: "muted", cls: "bg-[var(--ks-ink-700)] opacity-50" },
  stopped: { tone: "muted", cls: "bg-[var(--ks-ink-700)] opacity-50" },
}
const DOWNLOAD = "rounded-[5px] border border-[var(--ks-limestone-dark)] bg-white px-3 py-1.5 text-[13px] text-[var(--ks-ink-900)]"
const PANEL = "min-w-0 rounded-lg border border-[var(--ks-limestone)] bg-white p-5"
const TH = "px-2 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ks-ink-500)]"
const ATTENTION_TONE = { blocked: "alert", at_risk: "attention", waiting: "neutral" } as const

function StatusTab({ ideas, clock, copy, onDownload, onDownloadPdf, onOpenTrack }: {
  ideas: Submission[]; clock: string; copy: Copy; onDownload: (csv: string, filename: string) => void; onDownloadPdf: (input: StatusPdfInput) => void; onOpenTrack: (t: TrackId) => void
}) {
  const bars = trackCounts(ideas)
  const max = Math.max(1, ...bars.map((b) => b.count))
  const attention = needsAttention(ideas, clock)
  const rows = officeRows(ideas, clock)
  const total = officeTotals(rows)
  const tag = { blocked: copy.ibBlockedTag, at_risk: copy.ibAtRiskTag, waiting: copy.ibWaitingTag }
  const cell = "px-2 py-2.5 text-left"
  const officeHeader = ["Office", "To decide", "Find", "Get", "Pilot", "Fielded", "At risk", "Median days in step"]
  const median = (m: number | null) => String(m ?? copy.ibNoneYet)
  const pdfInput: StatusPdfInput = {
    kicker: fill(copy.ibStatusEyebrow, { week: weekOfLabel(clock) }),
    title: copy.ibStatusTitle,
    sample: copy.sampleDataNotice,
    byTrackHeading: copy.ibStatusByTrack,
    bars: bars.map((b) => ({ label: b.track.label, count: b.count })),
    attentionHeading: copy.ibStatusAttention,
    attentionNone: copy.ibStatusAttentionNone,
    attention: attention.map((a) => {
      const t = trackOf(a.idea)
      return { title: a.idea.formData.useCaseTitle || "Untitled idea", tag: tag[a.kind], line: `${t ? `${getTrack(t).label} · ` : ""}${a.why}` }
    }),
    officeHeading: copy.ibStatusByOffice,
    officeHeader,
    officeRows: [
      ...rows.map((r) => [businessUnitLabel(r.office), ...[r.toDecide, r.find, r.get, r.pilot, r.fielded, r.atRisk].map(String), median(r.medianDaysInStep)]),
      ["Total", ...[total.toDecide, total.find, total.get, total.pilot, total.fielded, total.atRisk].map(String), median(medianDaysInStep(ideas, clock))],
    ],
  }
  return (
    <div data-testid="status-wide" className={`flex flex-wrap gap-5 ${WIDE_AREA}`}>
      <section aria-label={copy.ibStatusByTrack} className={`${PANEL} flex-[3_1_640px]`}>
        <h2 className="m-0 mb-3.5 font-heading text-[17px] font-bold">{copy.ibStatusByTrack}</h2>
        <ul data-testid="status-bars" className="m-0 flex list-none flex-col gap-2.5 p-0">
          {bars.map((b) => {
            const bar = BAR[b.track.id] ?? { tone: "ink", cls: "bg-[var(--ks-ink-900)]" }
            return (
              <li key={b.track.id}>
                <button type="button" onClick={() => onOpenTrack(b.track.id)} aria-label={fill(copy.ibStatusOpenBoard, { track: b.track.label })}
                  className="grid w-full grid-cols-[160px_1fr_40px] items-center gap-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]">
                  <span>{b.track.label}</span>
                  <span className="block h-[18px] rounded-[3px] bg-[var(--surface-canvas,var(--ks-chalk))]" aria-hidden="true">
                    <span data-bar={b.track.id} data-tone={bar.tone} className={`block h-[18px] rounded-[3px] ${bar.cls}`} style={{ width: `${(b.count / max) * 100}%`, minWidth: b.count ? 4 : 0 }} />
                  </span>
                  <span className="text-right font-mono">{b.count}</span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="m-0 mt-3.5 text-xs text-[var(--ks-ink-500)]">{copy.ibStatusByTrackNote}</p>
      </section>

      <section aria-label={copy.ibStatusAttention} className={`${PANEL} flex-[2_1_420px]`}>
        <h2 className="m-0 mb-1 font-heading text-[17px] font-bold">{copy.ibStatusAttention}</h2>
        <p className="m-0 mb-3 text-[13px] text-[var(--ks-ink-500)]">{copy.ibStatusAttentionNote}</p>
        {attention.length === 0 ? <p className="text-sm">{copy.ibStatusAttentionNone}</p> : (
          <ul data-testid="status-attention" className="m-0 list-none p-0 text-sm">
            {attention.map((a) => {
              const t = trackOf(a.idea)
              return (
                <li key={`${a.kind}-${a.idea.id}`} className="border-t border-[var(--ks-limestone)]">
                  <Link href={`/submissions/${a.idea.id}`} className="block py-2.5 text-[var(--ks-ink-900)] no-underline hover:underline">
                    <span className="flex items-start justify-between gap-2">
                      <strong className="text-sm">{a.idea.formData.useCaseTitle || "Untitled idea"}</strong>
                      <SquareTag tone={ATTENTION_TONE[a.kind]} className="uppercase">{tag[a.kind]}</SquareTag>
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[var(--ks-ink-700)]">{t ? `${getTrack(t).label} · ` : ""}{a.why}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-label={copy.ibStatusByOffice} className={`${PANEL} flex-[1_1_100%] overflow-x-auto`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 font-heading text-[17px] font-bold">{copy.ibStatusByOffice}</h2>
          <div className="flex gap-2.5">
            <button type="button" className={DOWNLOAD}
              onClick={() => onDownload(officeCsv(rows, businessUnitLabel, medianDaysInStep(ideas, clock)), "decision-center-status.csv")}>
              {copy.ibStatusDownload}
            </button>
            <button type="button" className={DOWNLOAD} onClick={() => onDownloadPdf(pdfInput)}>
              {copy.ibStatusDownloadPdf}
            </button>
          </div>
        </div>
        <table data-testid="status-offices" className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="text-left">
              {officeHeader.map((h) => <th key={h} scope="col" className={`${TH} text-left`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.office} className="border-t border-[var(--ks-limestone)]">
                <th scope="row" className={`${cell} font-normal`}>{businessUnitLabel(r.office)}</th>
                {[r.toDecide, r.find, r.get, r.pilot, r.fielded, r.atRisk, r.medianDaysInStep ?? copy.ibNoneYet].map((v, i) => (
                  <td key={i} className={`${cell} ${i === 5 ? `font-semibold ${r.atRisk > 0 ? "text-[var(--ks-amber-dark)]" : "text-[var(--ks-ink-700)]"}` : ""} ${i === 6 ? "font-mono" : ""}`}>{v}</td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-[var(--ks-limestone-dark)] font-semibold">
              <th scope="row" className={`${cell} font-semibold`}>Total</th>
              {[total.toDecide, total.find, total.get, total.pilot, total.fielded, total.atRisk, medianDaysInStep(ideas, clock) ?? copy.ibNoneYet].map((v, i) => <td key={i} className={`${cell} ${i === 6 ? "font-mono" : ""}`}>{v}</td>)}
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  )
}
