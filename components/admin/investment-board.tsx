"use client"

// IB-5: the Decision Center as the investment board (Board, Compare and decide,
// Status). Rendered by app/decisions/page.tsx only where `features.investmentBoard`
// is on (ES2). `submissions` must already be the cleared ideas the viewer may see
// (decisionCenterCandidates); this component does not re-scope.

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { DecisionCenter } from "@/components/admin/decision-center"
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
  boardCounts, getTrack, health, readNextStep, stepProgress, trackOf,
  type Health, type NextStep, type Person, type TrackId,
} from "@/lib/nextSteps"
import { dayInStep } from "@/lib/nextStepView"
import { inventoryMatches } from "@/lib/nextStepAdvice"
import { formatKeystoneDate } from "@/lib/dateFormat"
import {
  filterBoard, groupByPhase, trackCounts, needsAttention, officeRows, officeTotals, officeCsv,
  medianDaysInStep, estimatedCost, riskOf, NOT_GIVEN, type BoardFilters,
} from "@/lib/investmentBoard"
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
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "")
const BOX = "border border-[var(--ks-limestone-dark)] bg-white"
const FIELD = "rounded border border-[var(--ks-limestone-dark)] bg-white px-2 py-1.5 text-sm"
const RISKS: RiskLevel[] = ["low", "medium", "high", "unknown"]
const HEALTHS: Health[] = ["needs_call", "on_track", "at_risk", "blocked", "done", "parked"]

// FIX-26: widths in pixels. An empty column stays narrow (FIX-24); a column with
// cards needs room to read. A group is never narrower than its columns plus gaps.
export const COLUMN_GAP = 8
export const EMPTY_COLUMN_WIDTH = 72
export const FULL_COLUMN_MIN = 180

export function groupLayout(counts: number[]): { minWidth: number; grow: number } {
  const columns = counts.reduce((sum, c) => sum + (c > 0 ? FULL_COLUMN_MIN : EMPTY_COLUMN_WIDTH), 0)
  const minWidth = columns + COLUMN_GAP * Math.max(counts.length - 1, 0)
  return { minWidth, grow: Math.max(counts.filter((c) => c > 0).length, 0.4) }
}

function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function InvestmentBoard({ submissions, viewer, initialFilters, tenant = getTenant(), people, now, fetchAdvice = getNextStepAdvice, save, onDownload = downloadCsv }: Props) {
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[var(--ks-ink-900)]">{copy.ibHeadline}</h1>
        <p className="text-sm text-[var(--ks-ink-700)]">{copy.ibSubline}</p>
      </div>
      <div role="tablist" aria-label={copy.ibTabsLabel} className="flex gap-1 border-b border-[var(--ks-limestone-dark)]">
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

      {tab === "board" && <BoardTab ideas={ideas} offices={offices} filters={filters} set={set} clearLink={() => setFilters((f) => ({ ...f, track: undefined, group: undefined }))} clock={clock} copy={copy} />}
      {tab === "compare" && (
        <CompareTab
          ideas={ideas} clock={clock} viewer={viewer} tenant={tenant} people={people} copy={copy}
          fetchAdvice={fetchAdvice} save={save} onSaved={(id, n) => setSaved((m) => ({ ...m, [id]: n }))}
        />
      )}
      {tab === "status" && (
        <StatusTab
          ideas={ideas} clock={clock} copy={copy} onDownload={onDownload}
          onOpenTrack={(track) => { setFilters({ track }); setTab("board") }}
        />
      )}
    </div>
  )
}

type Copy = ReturnType<typeof tenantCopy>

function BoardTab({ ideas, offices, filters, set, clearLink, clock, copy }: {
  ideas: Submission[]; offices: string[]; filters: BoardFilters
  set: <K extends keyof BoardFilters>(k: K, v: BoardFilters[K] | "") => void; clearLink: () => void; clock: string; copy: Copy
}) {
  const counts = boardCounts(ideas, clock)
  const shown = filterBoard(ideas, filters, clock)
  const { phases, parked } = groupByPhase(shown, clock)
  const measures = [
    { label: copy.ibMeasureWaiting, value: counts.waiting },
    { label: copy.ibMeasureRisk, value: counts.atRiskOrBlocked },
    { label: copy.ibMeasureMedian, value: counts.medianDaysToFirstTrack ?? copy.ibNoneYet },
    { label: copy.ibMeasureFielded, value: counts.fielded },
  ]
  const select = (id: string, label: string, value: string | undefined, options: { value: string; label: string }[], onChange: (v: string) => void) => (
    <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-semibold">
      {label}
      <select id={id} className={FIELD} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{copy.ibFilterAll}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )

  return (
    <div className="space-y-4">
      <dl data-testid="board-measures" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {measures.map((m) => (
          <div key={m.label} className={`${BOX} p-3`}>
            <dd className="font-heading text-2xl font-bold">{m.value}</dd>
            <dt className="text-sm text-[var(--ks-ink-700)]">{m.label}</dt>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-4">
        {select("ib-office", copy.ibFilterOffice, filters.office, offices.map((o) => ({ value: o, label: businessUnitLabel(o) })), (v) => set("office", v))}
        {select("ib-risk", copy.ibFilterRisk, filters.risk, RISKS.map((r) => ({ value: r, label: riskPillLabel(r) })), (v) => set("risk", v as RiskLevel | ""))}
        {select("ib-health", copy.ibFilterHealth, filters.health, HEALTHS.map((h) => ({ value: h, label: copy[HEALTH[h].key] })), (v) => set("health", v as Health | ""))}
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
      </div>

      <div data-testid="board-scroll" className="overflow-x-auto">
        <div className="flex gap-3">
          {phases.map((p) => {
            const layout = groupLayout(p.columns.map((c) => c.count))
            return (
            <section key={p.phase} aria-label={p.heading} data-phase={p.phase} style={{ flexGrow: layout.grow, flexShrink: 0, flexBasis: layout.minWidth, minWidth: layout.minWidth }} className="space-y-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-[0.08em]">{p.heading} <span>{p.count}</span></h2>
              <div className="flex" style={{ gap: COLUMN_GAP }}>
                {p.columns.map((c) => (
                  <Column key={c.track.id} track={c.track} count={c.count} ideas={c.ideas} clock={clock} copy={copy} />
                ))}
              </div>
            </section>
            )
          })}
        </div>
      </div>

      <div data-testid="board-strip" className={`${BOX} flex flex-wrap items-center gap-4 p-3 text-sm`}>
        <span className="font-semibold">{copy.ibStrip}</span>
        {parked.map((c) => (
          <details key={c.track.id}>
            <summary className="cursor-pointer">{c.track.label} <span data-testid={`count-${c.track.id}`}>{c.count}</span></summary>
            <ul className="mt-1 space-y-1">
              {c.ideas.map((s) => <li key={s.id}><Link href={`/submissions/${s.id}`} className="text-[var(--ks-active-blue-dark)] hover:underline">{s.formData.useCaseTitle || "Untitled idea"}</Link></li>)}
            </ul>
          </details>
        ))}
      </div>
      {shown.length === 0 && <p className="text-sm">{copy.ibBoardEmpty}</p>}
    </div>
  )
}

const FOLD = 5

function Column({ track, count, ideas, clock, copy }: { track: ReturnType<typeof getTrack>; count: number; ideas: Submission[]; clock: string; copy: Copy }) {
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
    <div data-track={track.id} data-empty={count === 0 ? "true" : undefined} style={count === 0 ? { flex: `0 0 ${EMPTY_COLUMN_WIDTH}px` } : { minWidth: FULL_COLUMN_MIN }} className={`min-w-0 space-y-2 ${count === 0 ? "" : "flex-1 basis-0"}`}>
      <h3 className="break-words text-sm font-semibold">{track.label} <span data-testid={`count-${track.id}`}>{count}</span></h3>
      {visible.map((s) => <Card key={s.id} s={s} clock={clock} copy={copy} />)}
      {rest > 0 && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={linkCls}>
          {open ? copy.ibShowFewer : fill(copy.ibShowMore, { n: String(rest) })}
        </button>
      )}
    </div>
  )
}

function Card({ s, clock, copy }: { s: Submission; clock: string; copy: Copy }) {
  const h = health(s, clock)!
  const hv = HEALTH[h]
  const ns = readNextStep(s)
  const day = dayInStep(s, clock)
  const track = trackOf(s)
  const progress = stepProgress(s)
  const title = s.formData.useCaseTitle || "Untitled idea"
  const toDecide = track === "to_decide"
  const suggestion = toDecide && ns?.suggested ? `${fill(copy.ibSuggestedBy, { name: ns.suggested.by.name })} ${getTrack(ns.suggested.track).label}` : null
  const line2 = [
    shortBusinessUnitLabel(getBusinessUnit(s)),
    riskPillLabel(riskOf(s)),
    day !== null ? fill(copy.ibCardDay, { n: String(day) }) : null,
  ].filter(Boolean).join(" · ")
  const stepsText = progress ? fill(copy.nsStepsDone, { done: String(progress.done), total: String(progress.total) }) : null
  const statusWord = toDecide ? null : copy[hv.key]
  const name = [title, line2, statusWord, stepsText, suggestion].filter(Boolean).join(". ")
  return (
    <Link href={`/submissions/${s.id}`} data-testid="board-card" aria-label={name} className={`${BOX} block break-words px-2 py-1.5 text-xs hover:border-[var(--ks-ink-900)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]`}>
      <p data-card="title" title={title} className="truncate text-sm font-semibold">{title}</p>
      <p data-card="office-risk" className="truncate text-[var(--ks-ink-700)]">{line2}</p>
      {(statusWord || stepsText) && (
        <p data-card="health-day" className="flex flex-wrap items-center gap-x-2">
          {statusWord && <span className={`inline-flex items-center gap-1 rounded border px-1 text-xs font-semibold ${hv.cls}`}><span aria-hidden="true">{hv.mark}</span>{statusWord}</span>}
          {stepsText && <span>{stepsText}</span>}
        </p>
      )}
      {suggestion && <span className="sr-only">{suggestion}</span>}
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
  return (
    <DecisionCenter
      submissions={ideas}
      comparisonExtras={{
        leadRows,
        extraRows,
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

function StatusTab({ ideas, clock, copy, onDownload, onOpenTrack }: {
  ideas: Submission[]; clock: string; copy: Copy; onDownload: (csv: string, filename: string) => void; onOpenTrack: (t: TrackId) => void
}) {
  const bars = trackCounts(ideas)
  const max = Math.max(1, ...bars.map((b) => b.count))
  const attention = needsAttention(ideas, clock)
  const rows = officeRows(ideas, clock)
  const total = officeTotals(rows)
  const tag = { blocked: copy.ibBlockedTag, at_risk: copy.ibAtRiskTag, waiting: copy.ibWaitingTag }
  const cell = "px-2 py-1 text-right"
  return (
    <div className="space-y-6">
      <section aria-label={copy.ibStatusByTrack} className="space-y-1">
        <h2 className="font-heading text-lg font-bold">{copy.ibStatusByTrack}</h2>
        <ul data-testid="status-bars" className="space-y-1">
          {bars.map((b) => (
            <li key={b.track.id}>
              <button type="button" onClick={() => onOpenTrack(b.track.id)} aria-label={fill(copy.ibStatusOpenBoard, { track: b.track.label })}
                className="flex w-full items-center gap-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ks-active-blue)]">
                <span className="w-40 shrink-0">{b.track.label}</span>
                <span className="h-3 bg-[var(--ks-ink-900)]" style={{ width: `${(b.count / max) * 100}%`, minWidth: b.count ? 4 : 0 }} aria-hidden="true" />
                <span className="font-semibold">{b.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={copy.ibStatusAttention} className="space-y-1">
        <h2 className="font-heading text-lg font-bold">{copy.ibStatusAttention}</h2>
        {attention.length === 0 ? <p className="text-sm">{copy.ibStatusAttentionNone}</p> : (
          <ul data-testid="status-attention" className="space-y-1 text-sm">
            {attention.map((a) => (
              <li key={`${a.kind}-${a.idea.id}`} className={`${BOX} p-2`}>
                <span className="font-semibold">{tag[a.kind]}</span>{" · "}
                <Link href={`/submissions/${a.idea.id}`} className="text-[var(--ks-active-blue-dark)] hover:underline">{a.idea.formData.useCaseTitle || "Untitled idea"}</Link>
                {" · "}{a.why}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={copy.ibStatusByOffice} className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-bold">{copy.ibStatusByOffice}</h2>
          <button type="button" className="rounded border border-[var(--ks-limestone-dark)] bg-white px-3 py-2 text-sm font-semibold"
            onClick={() => onDownload(officeCsv(rows, businessUnitLabel, medianDaysInStep(ideas, clock)), "decision-center-status.csv")}>
            {copy.ibStatusDownload}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table data-testid="status-offices" className={`${BOX} w-full text-sm`}>
            <thead>
              <tr className="text-left">
                {["Office", "To decide", "Find", "Get", "Pilot", "Fielded", "At risk", "Median days in step"].map((h, i) => <th key={h} scope="col" className={i ? cell : "px-2 py-1"}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.office}>
                  <th scope="row" className="px-2 py-1 text-left font-normal">{businessUnitLabel(r.office)}</th>
                  {[r.toDecide, r.find, r.get, r.pilot, r.fielded, r.atRisk, r.medianDaysInStep ?? copy.ibNoneYet].map((v, i) => <td key={i} className={cell}>{v}</td>)}
                </tr>
              ))}
              <tr className="font-semibold">
                <th scope="row" className="px-2 py-1 text-left">Total</th>
                {[total.toDecide, total.find, total.get, total.pilot, total.fielded, total.atRisk, medianDaysInStep(ideas, clock) ?? copy.ibNoneYet].map((v, i) => <td key={i} className={cell}>{v}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
