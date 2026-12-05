"use client"

// F5-2 (#319): the executive AI portfolio report, below the band. Presentation
// only. Every number comes in on `data.report` (lib/portfolioReport.ts); this file
// formats, sorts and filters what it is given and never works a figure out
// itself. Ordering follows docs/design/cockpit/Portfolio-Report.dc.html.

import { Fragment, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { SectionTitle } from "@/components/cockpit/section-title"
import { MeasurePanel, MeasureRow } from "@/components/cockpit/measure-panel"
import { SquareTag, Track, type SquareTagTone } from "@/components/cockpit/square-tag"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig } from "@/lib/tenant"
import type { ReportResponse } from "@/lib/portfolioReportApi"
import { riskTopReasonLine, officeShortCode, type PortfolioIdea, type OfficeRow } from "@/lib/portfolioReport"
import { OverlapGroups } from "./overlap-groups"
import { Dialog, DialogTrigger } from "@/components/ui/dialog"
import { DrilldownDialogContent } from "@/components/dashboard/kpi-card"
import type { DuplicateClusterDrilldownItem } from "@/lib/dashboard/drilldown"
import { boardHrefFor } from "@/lib/investmentBoard"
import { formatKeystoneDate } from "@/lib/dateFormat"
import { formatDays } from "@/lib/timeToDecision"
import type { SubmissionStatus } from "@/lib/reviewWorkflow"

type Copy = ReturnType<typeof tenantCopy>

export const FIRST_ROWS = 10
/** MOCK-5: the Decisions track runs from 0 to this many days. */
const TRACK_DAYS = 30

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]"
const LINK = `font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline ${FOCUS}`
const TH =
  "border-b border-[var(--ks-limestone-dark)] bg-white px-3 py-2.5 text-left font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"
const TD = "border-b border-[var(--ks-limestone)] p-3 align-middle text-sm text-[var(--ks-ink-900)]"
const BOX = "overflow-x-auto rounded-lg border border-[var(--ks-limestone-dark)] bg-white"
const FIELD = `border border-[var(--ks-limestone-dark)] bg-white px-2.5 py-1.5 text-[13px] text-[var(--ks-ink-900)] ${FOCUS}`

export const fill = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

type RiskFilter = "" | "high" | "medium" | "low" | "unknown"
type Filters = { risk: RiskFilter; office: string; noPriority: boolean; decided: boolean; overlap: boolean }
const NO_FILTERS: Filters = { risk: "", office: "", noPriority: false, decided: false, overlap: false }

type SortKey = "idea" | "status" | "risk" | "days" | "decidedBy"
type Sort = { key: SortKey; dir: "ascending" | "descending" }
const RANK = { high: 0, medium: 1, low: 2, unknown: 3 } as const

function compare(key: SortKey, a: PortfolioIdea, b: PortfolioIdea): number {
  switch (key) {
    case "idea":
      return a.title.localeCompare(b.title)
    case "status":
      return a.status.localeCompare(b.status)
    case "decidedBy":
      return a.decidedBy.localeCompare(b.decidedBy)
    case "days":
      return (a.daysValue ?? -1) - (b.daysValue ?? -1)
    default:
      return RANK[a.riskLevel] - RANK[b.riskLevel] || (b.daysValue ?? -1) - (a.daysValue ?? -1)
  }
}

// MOCK-5: the status word in a square tag; words carry the meaning, the tone only adds to it.
function statusTone(key: SubmissionStatus): SquareTagTone {
  return key === "approved" ? "healthy" : key === "submitted" || key === "in_review" ? "info" : "neutral"
}

function riskTone(level: PortfolioIdea["riskLevel"]): SquareTagTone {
  return level === "high" ? "alert" : level === "medium" ? "attention" : "neutral"
}

export function sortIdeas(ideas: PortfolioIdea[], sort: Sort): PortfolioIdea[] {
  const sign = sort.dir === "ascending" ? 1 : -1
  return [...ideas].sort((a, b) => sign * compare(sort.key, a, b) || a.id.localeCompare(b.id))
}

function Bar({ percent }: { percent: number }) {
  return (
    <span className="block h-2 w-full bg-[var(--ks-limestone)]" aria-hidden="true">
      <span className="block h-2 bg-[var(--ks-basalt)]" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </span>
  )
}

function Table({ min, children, label }: { min: number; children: ReactNode; label: string }) {
  return (
    <div className={BOX} tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse" style={{ minWidth: min }}>
        {children}
      </table>
    </div>
  )
}

export function ReportView({
  data,
  tenant,
  note,
  briefing,
}: {
  data: ReportResponse
  tenant: TenantConfig
  /** Plumb's note section (F5-5). Without one, only the section title is drawn. */
  note?: ReactNode
  /** The kept Decision Center briefing section, under the note (F5-5). */
  briefing?: ReactNode
}) {
  const copy = tenantCopy(tenant)
  // MOCK-5: the report matches its approved mock. ES2 only (the copy it reads is empty elsewhere).
  const mock = tenant.features.cockpitLook === true
  const { report } = data
  const { risk, decisions, overlap, dataCheck } = report.summary
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [sort, setSort] = useState<Sort>({ key: "risk", dir: "ascending" })
  const [showAll, setShowAll] = useState(false)
  const [opened, setOpened] = useState<Set<string>>(new Set())

  const realRows = report.offices.rows.filter((r) => r.id !== "")
  const withIdeas = realRows.filter((r) => r.ideas > 0).length
  const total = report.ideas.length
  const ideasWord = count(total, "idea", "ideas")

  const jump = (next: Partial<Filters>) => () => {
    setFilters({ ...NO_FILTERS, ...next })
    setShowAll(false)
  }

  const filtered = useMemo(
    () =>
      report.ideas.filter(
        (i) =>
          (!filters.risk || i.riskLevel === filters.risk) &&
          (!filters.office || i.office === filters.office) &&
          (!filters.noPriority || i.priority.labels.length === 0) &&
          (!filters.decided || i.decided) &&
          (!filters.overlap || i.inOverlap),
      ),
    [report.ideas, filters],
  )

  // FIX-27 (ES2): filtered to overlapping ideas, rows sit under their group, not their office.
  const reviewGroups = !!copy.reportOverlapReview
  const byGroup = reviewGroups && filters.overlap
  const overlapList = overlap.list

  const groups = useMemo(() => {
    const order = byGroup ? overlapList.map((g) => g.id) : report.offices.rows.map((r) => r.label)
    const names0 = new Map<string, string>(byGroup ? overlapList.map((g) => [g.id, g.title]) : [])
    const keyOf = (i: PortfolioIdea) => (byGroup ? (overlapList.find((g) => g.memberIds.includes(i.id))?.id ?? i.office) : i.office)
    const sorted = sortIdeas(filtered, sort)
    const byKey = new Map<string, PortfolioIdea[]>()
    for (const i of sorted) byKey.set(keyOf(i), [...(byKey.get(keyOf(i)) ?? []), i])
    const keys = [...order.filter((n) => byKey.has(n)), ...[...byKey.keys()].filter((n) => !order.includes(n))]
    let left = showAll ? Infinity : FIRST_ROWS
    return keys
      .map((key) => {
        const all = byKey.get(key)!
        const rows = all.slice(0, Math.max(0, left))
        left -= rows.length
        return { key, name: names0.get(key) ?? key, groupId: names0.has(key) ? key : undefined, all, rows }
      })
      .filter((g) => mock || g.rows.length > 0)
  }, [filtered, sort, showAll, report.offices.rows, byGroup, overlapList, mock])

  const sortLabel: Record<SortKey, string> = {
    idea: copy.reportColIdea.toLowerCase(),
    status: copy.reportIdeasColStatus.toLowerCase(),
    risk: copy.reportFilterRisk.toLowerCase() + ", " + (sort.dir === "ascending" ? "highest first" : "lowest first"),
    days: copy.reportIdeasColDays.toLowerCase(),
    decidedBy: copy.reportIdeasColDecidedBy.toLowerCase(),
  }

  const heading = (key: SortKey, label: string) => (
    <th
      key={key}
      scope="col"
      aria-sort={sort.key === key ? sort.dir : "none"}
      className={TH}
    >
      <button
        type="button"
        onClick={() =>
          setSort((s) => (s.key === key ? { key, dir: s.dir === "ascending" ? "descending" : "ascending" } : { key, dir: "ascending" }))
        }
        className={`font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${FOCUS}`}
      >
        {label}
        <span aria-hidden="true">{sort.key === key ? (sort.dir === "ascending" ? " ↑" : " ↓") : ""}</span>
      </button>
    </th>
  )

  const medianText =
    decisions.medianDays === undefined ? copy.timeToDecisionEmpty : fill(copy.reportDecisionsMedian, { days: formatDays(decisions.medianDays) })
  const officeNames = (names: string[]) => names.join(", ")
  const preparedOn = formatKeystoneDate(new Date(data.now).toISOString())
  const holderKind = (k: "reviewer" | "office") => (k === "reviewer" ? copy.reportHolderReviewer : copy.reportHolderOffice)
  const topReasonLine = riskTopReasonLine(copy, risk)
  // FIX-25: ES2 only. An empty key keeps the panel as it was.
  const overlapSummary = !!copy.reportOverlapSeeGroups
  // FIX-38 (ES2): the panel counts only groups still waiting a decision; other tenants keep every group.
  const ov = overlapSummary ? overlap.open : overlap
  const decidedParts = overlapSummary
    ? [
        overlap.open.keptSeparate > 0 ? fill(copy.reportOverlapKept, { n: overlap.open.keptSeparate }) : "",
        overlap.open.combined > 0 ? fill(copy.reportOverlapCombined, { n: overlap.open.combined }) : "",
      ].filter(Boolean)
    : []
  const decidedLine = decidedParts.join(", ")
  // FIX-27: the same list My work opens, built from the report's own groups.
  const groupEntries: DuplicateClusterDrilldownItem[] = ov.list.map((g) => ({
    id: g.id,
    title: g.title,
    bureau: g.offices.join(","),
    bureauLabel: g.offices.map(officeShortCode).join(" / "),
    stage: g.stage,
    cardField: g.waiting ? copy.pendingClusterField : "Decided",
    memberIds: g.memberIds,
  }))
  const shownIds = groups.flatMap((g) => g.rows.map((r) => r.id))
  const allOpen = shownIds.length > 0 && shownIds.every((id) => opened.has(id))
  const toggleOpen = (id: string) =>
    setOpened((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const medianFor = (label: string) => report.offices.rows.find((r) => r.label === label)?.medianDays
  const goal = mock ? tenant.decisionGoalDays : undefined
  const dataCheckLine = (
    <>
<strong>{copy.reportDataCheckLabel}</strong>{" "}
        {fill(copy.reportDataCheckComplete, { count: dataCheck.withOfficeAndRisk, total })}
        {" · "}
        {dataCheck.noMeasure === 1
          ? copy.reportDataCheckNoMeasureOne
          : fill(copy.reportDataCheckNoMeasure, { count: dataCheck.noMeasure })}
        {dataCheck.officesWithNoIdeas > 0 ? (
          <>
            {" · "}
            {fill(dataCheck.officesWithNoIdeas === 1 ? copy.reportDataCheckEmptyOfficesOne : copy.reportDataCheckEmptyOffices, {
              count: dataCheck.officesWithNoIdeas,
              names: officeNames(dataCheck.officesWithNoIdeasLabels),
            })}
          </>
        ) : null}
        {dataCheck.noPriority > 0 ? (
          <>
            {" · "}
            <a href="#report-ideas" onClick={jump({ noPriority: true })} className={LINK}>
              {dataCheck.noPriority === 1
                ? copy.reportDataCheckNoPriorityOne
                : fill(copy.reportDataCheckNoPriority, { count: dataCheck.noPriority })}
            </a>
          </>
        ) : null}
    </>
  )
  const anyFilter = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)

  return (
    <div className="flex flex-col gap-7">
      <SectionTitle
        title={report.scopeLabel ?? copy.reportScopeWhole}
        context={fill(copy.reportContext, {
          ideas: ideasWord,
          offices: withIdeas,
          total: realRows.length,
          period: report.period.label,
        })}
      />

      <MeasureRow>
        <MeasurePanel
          number={1}
          title={copy.reportRiskTitle}
          accent="amber"
          tag={risk.high > 0 ? <SquareTag tone="attention">{copy.reportRiskTag.toUpperCase()}</SquareTag> : undefined}
          question={copy.reportRiskQuestion}
          bigNumber={risk.high}
          meaning={
            <>
              {fill(copy.reportRiskMeaning, { total: risk.total })}
              {topReasonLine ? <> {topReasonLine}</> : null}
            </>
          }
          track={
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={`${copy.portfolioRiskHigh} ${risk.high}, ${copy.portfolioRiskMedium} ${risk.medium}, ${copy.portfolioRiskLow} ${risk.low}${copy.reportRiskNotAssessed ? `, ${copy.reportRiskNotAssessed} ${risk.unassessed}` : ""}`}>
              {(
                [
                  [copy.portfolioRiskHigh, risk.high, "var(--ks-alert)"],
                  [copy.portfolioRiskMedium, risk.medium, "var(--ks-ink-700)"],
                  [copy.portfolioRiskLow, risk.low, "var(--ks-limestone-dark)"],
                  ...(copy.reportRiskNotAssessed ? ([[copy.reportRiskNotAssessed, risk.unassessed, "var(--ks-limestone)"]] as const) : []),
                ] as ReadonlyArray<readonly [string, number, string]>
              ).map(([word, n, color]) => (
                <li key={word} className="flex items-center gap-2.5 text-xs">
                  {word === copy.reportRiskNotAssessed ? (
                    <a href="#report-ideas" onClick={jump({ risk: "unknown" })} className={`w-[110px] ${LINK}`}>{word}</a>
                  ) : (
                    <span className="w-[70px]">{word}</span>
                  )}
                  <span className="h-2" style={{ width: `${risk.total ? Math.round((n / risk.total) * 50) : 0}%`, minWidth: n ? 4 : 0, background: color }} aria-hidden="true" />
                  <span className="font-mono">{n}</span>
                </li>
              ))}
            </ul>
          }
          action={
            <a href="#report-ideas" onClick={jump({ risk: "high" })} className={`w-fit text-sm ${LINK}`}>
              {copy.reportRiskLink}
            </a>
          }
        />
        <MeasurePanel
          number={2}
          title={copy.reportDecisionsTitle}
          question={copy.reportDecisionsQuestion}
          bigNumber={decisions.decided}
          meaning={fill(report.clearedByNextStep ? copy.rpDecisionsMeaning : copy.reportDecisionsMeaning, {
            total: total,
            approved: decisions.approved,
            notApproved: decisions.notApproved,
          })}
          track={
            goal !== undefined && copy.reportDecisionsGoalCaption ? (
              <Track
                label={
                  decisions.medianDays === undefined
                    ? medianText
                    : fill(copy.reportDecisionsGoalCaption, { days: formatDays(decisions.medianDays), goal })
                }
                actualPercent={decisions.medianDays === undefined ? undefined : (decisions.medianDays / TRACK_DAYS) * 100}
                plannedPercent={(goal / TRACK_DAYS) * 100}
              />
            ) : (
              <Track label={medianText} actualPercent={total ? (decisions.decided / total) * 100 : 0} />
            )
          }
          action={
            <a href="#report-ideas" onClick={jump({ decided: true })} className={`w-fit text-sm ${LINK}`}>
              {copy.reportDecisionsLink}
            </a>
          }
        />
        <MeasurePanel
          number={3}
          title={copy.reportOverlapTitle}
          accent="blue"
          className={overlapSummary ? "relative" : undefined}
          question={copy.reportOverlapQuestion}
          bigNumber={ov.groups}
          meaning={
            <>
              {ov.groups === 0
                ? overlap.groups === 0 || !overlapSummary
                  ? copy.reportOverlapNone
                  : decidedLine && copy.reportOverlapNoneWaiting
                    ? `${copy.reportOverlapNoneWaiting} \u00b7 `
                    : null
                : fill(copy.reportOverlapMeaning, {
                    groups: count(ov.groups, "group", "groups"),
                    ideas: count(ov.ideas, "idea", "ideas"),
                    offices: count(ov.offices, "office", "offices"),
                  })}
              {decidedLine ? <span data-overlap-decided className={ov.groups === 0 && copy.reportOverlapNoneWaiting ? undefined : "mt-1 block"}>{decidedLine}</span> : null}
            </>
          }
          track={
            ov.largest ? (
              <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">
                {overlapSummary
                  ? fill(copy.reportOverlapLargestShort, { title: ov.largest.title, offices: ov.largest.offices.length })
                  : fill(copy.reportOverlapLargest, { title: ov.largest.title, offices: officeNames(ov.largest.offices) })}
              </p>
            ) : undefined
          }
          action={
            ov.groups > 0 ? (
              <div className="flex flex-col gap-2">
                {overlapSummary ? (
                  <OverlapGroups
                    groups={ov.list}
                    copy={{
                      seeGroups: copy.reportOverlapSeeGroups,
                      seeGroupsOne: copy.reportOverlapSeeGroupsOne,
                      groupIdeas: copy.reportOverlapGroupIdeas,
                      popoverLabel: copy.reportOverlapPopoverLabel,
                      decide: copy.reportOverlapGroupDecide,
                      decided: copy.reportOverlapGroupDecided,
                    }}
                  />
                ) : (
                /* FIX-14: each group opens its own decision page; the table filter stays below. */
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {ov.list.map((g) => (
                    <li key={g.id} className="text-[13px] text-[var(--ks-ink-700)]">
                      <span className="font-semibold text-[var(--ks-ink-900)]">{g.title}</span>
                      {" · "}
                      {fill(copy.reportOverlapGroupLine, { ideas: count(g.ideas, "idea", "ideas"), offices: officeNames(g.offices) })}
                      {" · "}
                      <Link href={g.href} className={LINK}>
                        {g.waiting ? copy.reportOverlapGroupDecide : copy.reportOverlapGroupDecided}
                      </Link>
                    </li>
                  ))}
                </ul>
                )}
                {reviewGroups ? (
                  // FIX-27: the last link opens the groups, not a filtered list.
                  ov.list.length === 1 ? (
                    <Link href={ov.list[0].href} className={`w-fit text-sm ${LINK}`}>
                      {copy.reportOverlapReviewOne}
                    </Link>
                  ) : (
                    <Dialog>
                      <DialogTrigger asChild>
                        <button type="button" aria-haspopup="dialog" className={`w-fit text-sm ${LINK}`}>
                          {copy.reportOverlapReview.replace("{n}", String(ov.list.length))}
                        </button>
                      </DialogTrigger>
                      <DrilldownDialogContent label={copy.duplicatesLabel} items={groupEntries} id="duplicates" />
                    </Dialog>
                  )
                ) : (
                  <a href="#report-ideas" onClick={jump({ overlap: true })} className={`w-fit text-sm ${LINK}`}>
                    {copy.reportOverlapLink}
                  </a>
                )}
              </div>
            ) : undefined
          }
        />
      </MeasureRow>

      {overlapSummary && overlap.groups > 0 ? (
        // FIX-25: print only, so the leave-behind keeps every group the panel now folds away.
        <section data-report="overlap-print" className="hidden print:block">
          <h3 className="m-0 text-sm font-bold">{copy.reportOverlapPopoverLabel}</h3>
          <ul className="m-0 list-none p-0 text-[13px]">
            {overlap.list.map((g) => (
              <li key={g.id}>
                <strong>{g.title}</strong>
                {" · "}
                {fill(copy.reportOverlapGroupIdeas, { n: g.ideas })}
                {" · "}
                {g.offices.map(officeShortCode).join(", ")}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {mock && copy.reportDataCheckMissing ? (
        <details data-report="data-check" className="rounded-lg border border-[var(--ks-limestone-dark)] bg-white px-4 py-3 text-[13px] text-[var(--ks-ink-900)]">
          <summary className={`cursor-pointer ${FOCUS}`}>{dataCheckLine}</summary>
          {dataCheck.noMeasure > 0 ? (
            <p className="mb-0 mt-2.5 text-[var(--ks-ink-700)]">
              {fill(copy.reportDataCheckMissing, {
                titles: dataCheck.noMeasureIds.map((id) => report.ideas.find((i) => i.id === id)?.title ?? id).join(", "),
              })}
            </p>
          ) : null}
        </details>
      ) : (
        <p data-report="data-check" className="m-0 rounded-lg border border-[var(--ks-limestone-dark)] bg-white px-4 py-3 text-[13px] text-[var(--ks-ink-900)]">
          {dataCheckLine}
        </p>
      )}

      <section aria-label={copy.reportLeaderTitle} className="flex flex-col gap-3.5">
        <SectionTitle
          title={copy.reportLeaderTitle}
          context={fill(copy.reportLeaderContext, { count: report.needsLeader.items.length, open: report.needsLeader.openCount })}
        />
        {report.needsLeader.items.length === 0 ? (
          <p className="m-0 rounded-lg border border-[var(--ks-limestone-dark)] bg-white px-4 py-3.5 text-sm">{copy.reportLeaderEmpty}</p>
        ) : (
          <Table min={820} label={copy.reportLeaderTitle}>
            <thead>
              <tr>
                <th scope="col" className={TH}>{copy.reportColIdea}</th>
                <th scope="col" className={TH}>{copy.reportColWhy}</th>
                <th scope="col" className={TH}>{copy.reportColHolder}</th>
                <th scope="col" className={TH}>{copy.reportColDays}</th>
                <th scope="col" className={TH}>{copy.reportColOpen}</th>
              </tr>
            </thead>
            <tbody>
              {report.needsLeader.items.map((it) => (
                <tr key={`${it.kind}-${it.id}`}>
                  <th scope="row" className={`${TD} text-left font-semibold`}>{it.title}</th>
                  <td className={TD}>{it.why}</td>
                  <td className={TD}>
                    <div className="font-semibold">{it.heldBy}</div>
                    <div className="text-xs text-[var(--ks-ink-700)]">{holderKind(it.heldByKind)}</div>
                  </td>
                  <td className={`${TD} font-mono text-[13px]`}>{formatDays(it.daysWaiting)}</td>
                  <td className={TD}>
                    <Link href={it.href} className={LINK} aria-label={`${copy.reportOpenLink}: ${it.title}`}>
                      {copy.reportOpenLink}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <section aria-label={copy.reportOfficesTitle} className="flex flex-col gap-3.5">
        <SectionTitle title={copy.reportOfficesTitle} context={copy.reportOfficesContext} />
        <Table min={820} label={copy.reportOfficesTitle}>
          <thead>
            <tr>
              <th scope="col" className={TH}>{copy.reportOfficesColOffice}</th>
              <th scope="col" className={TH}>{copy.reportOfficesColIdeas}</th>
              <th scope="col" className={TH}>{copy.reportOfficesColHigh}</th>
              <th scope="col" className={TH}>{copy.reportOfficesColReview}</th>
              <th scope="col" className={TH}>{copy.reportOfficesColDecided}</th>
              <th scope="col" className={TH}>{copy.reportOfficesColMedian}</th>
              <th scope="col" className={TH} style={{ width: 240 }}>{copy.reportOfficesColShare}</th>
            </tr>
          </thead>
          <tbody>
            {report.offices.rows.map((r) => (
              <OfficeLine key={r.id || "none"} row={r} copy={copy} />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={`${TD} text-left font-bold`}>{copy.reportOfficesTotal}</th>
              <td className={`${TD} font-mono`}>{report.offices.totals.ideas}</td>
              <td className={`${TD} font-mono`}>{report.offices.totals.highRisk}</td>
              <td className={`${TD} font-mono`}>{report.offices.totals.inReview}</td>
              <td className={`${TD} font-mono`}>{report.offices.totals.decided}</td>
              <td className={`${TD} font-mono`}>{report.offices.totals.medianDays ?? "–"}</td>
              <td className={TD} />
            </tr>
          </tfoot>
        </Table>
      </section>

      {report.clearedByNextStep ? (
        <section data-testid="cleared-by-next-step" aria-label={copy.rpTitle} className="flex flex-col gap-3.5">
          <SectionTitle title={copy.rpTitle} />
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 md:grid-cols-5">
            {(
              [
                ["to_decide", copy.rpToDecide, report.clearedByNextStep.toDecide],
                ["find", copy.rpFind, report.clearedByNextStep.find],
                ["get", copy.rpGet, report.clearedByNextStep.get],
                ["pilot", copy.rpPilot, report.clearedByNextStep.pilot],
                ["fielded", copy.rpFielded, report.clearedByNextStep.fielded],
              ] as const
            ).map(([key, label, n]) => (
              <li key={key} className="min-w-0 rounded-[5px] border border-[var(--ks-limestone)] bg-white p-2.5">
                <Link href={boardHrefFor(key)} className={`block text-sm no-underline ${FOCUS}`}>
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--ks-ink-500)]">{label}</span>
                  <span className={`block font-[family-name:var(--font-head)] text-[26px] font-black ${key === "to_decide" ? "text-[var(--ks-amber-dark)]" : key === "pilot" ? "text-[var(--ks-active-blue-dark)]" : key === "fielded" ? "text-[var(--ks-on-track)]" : "text-[var(--ks-ink-900)]"}`}>{n}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="m-0 text-sm text-[var(--ks-ink-700)]">{fill(copy.rpAtRisk, { n: report.clearedByNextStep.atRiskOrBlocked })}</p>
        </section>
      ) : null}

      <section id="report-ideas" aria-label={copy.reportIdeasTitle} className="flex scroll-mt-24 flex-col gap-3.5">
        <SectionTitle
          title={copy.reportIdeasTitle}
          context={fill(copy.reportIdeasContext, { ideas: count(filtered.length, "idea", "ideas"), sort: sortLabel[sort.key] })}
        />
        <div className="flex flex-wrap items-center gap-4 text-[13px]">
          <label className="flex items-center gap-2">
            {copy.reportFilterRisk}
            <select
              className={FIELD}
              value={filters.risk}
              onChange={(e) => setFilters((f) => ({ ...f, risk: e.target.value as RiskFilter }))}
            >
              <option value="">{copy.reportFilterAll}</option>
              <option value="high">{copy.portfolioRiskHigh}</option>
              <option value="medium">{copy.portfolioRiskMedium}</option>
              <option value="low">{copy.portfolioRiskLow}</option>
              <option value="unknown">{copy.portfolioRiskUnassessed}</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            {copy.reportFilterOffice}
            <select className={FIELD} value={filters.office} onChange={(e) => setFilters((f) => ({ ...f, office: e.target.value }))}>
              <option value="">{copy.reportFilterAll}</option>
              {report.offices.rows.map((r) => (
                <option key={r.id || "none"} value={r.label}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={filters.noPriority} onChange={(e) => setFilters((f) => ({ ...f, noPriority: e.target.checked }))} />
            {copy.reportFilterNoPriority}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={filters.decided} onChange={(e) => setFilters((f) => ({ ...f, decided: e.target.checked }))} />
            {copy.reportFilterDecided}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={filters.overlap} onChange={(e) => setFilters((f) => ({ ...f, overlap: e.target.checked }))} />
            {copy.reportFilterOverlap}
          </label>
          {anyFilter ? (
            <button type="button" onClick={jump({})} className={`text-sm ${LINK}`}>
              {copy.reportFilterClear}
            </button>
          ) : null}
          {mock && copy.reportExpandAll && shownIds.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpened(allOpen ? new Set() : new Set(shownIds))}
              className={`border border-[var(--ks-limestone-dark)] bg-white px-3 py-1.5 text-[13px] font-semibold text-[var(--ks-ink-900)] ${FOCUS}`}
            >
              {allOpen ? copy.reportCollapseAll : copy.reportExpandAll}
            </button>
          ) : null}
        </div>

        {filtered.length === 0 ? (
          <p role="status" className="m-0 rounded-lg border border-[var(--ks-limestone-dark)] bg-white px-4 py-3.5 text-sm">
            {copy.reportIdeasNone}
          </p>
        ) : (
          <Table min={980} label={copy.reportIdeasTitle}>
            <thead>
              <tr>
                {mock && copy.reportRankLabel ? <th scope="col" className={TH} style={{ width: 70 }}>{copy.reportRankHeading}</th> : null}
                {heading("idea", copy.reportColIdea)}
                {heading("status", copy.reportIdeasColStatus)}
                {heading("risk", copy.reportIdeasColRisk)}
                {heading("days", copy.reportIdeasColDays)}
                {heading("decidedBy", copy.reportIdeasColDecidedBy)}
                <th scope="col" className={TH}>{copy.reportIdeasColPriority}</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.key} data-report-group={g.name} data-overlap-group={g.groupId}>
                <tr>
                  <th scope="rowgroup" colSpan={mock ? 7 : 6} className="border-b border-[var(--ks-limestone-dark)] bg-[var(--ks-limestone)] px-4 py-3 text-left">
                    <span data-group-name className="block font-[family-name:var(--font-head)] text-base font-bold text-[var(--ks-ink-900)]">{g.name}</span>
                    <span className="block text-xs font-normal text-[var(--ks-ink-700)]">
                      {fill(copy.reportGroupSummary, {
                        ideas: count(g.all.length, "idea", "ideas"),
                        high: g.all.filter((i) => i.riskLevel === "high").length,
                        decided: g.all.filter((i) => i.decided).length,
                      })}
                      {mock && copy.reportGroupMedian && !g.groupId
                        ? ` · ${
                            medianFor(g.name) === undefined
                              ? copy.reportGroupNoDecisions
                              : fill(copy.reportGroupMedian, { days: formatDays(medianFor(g.name)!) })
                          }`
                        : ""}
                    </span>
                    {mock && copy.reportGroupFocus && !g.groupId ? (
                      <button
                        type="button"
                        aria-label={fill(copy.reportGroupFocusLabel, { office: g.name })}
                        onClick={() => {
                          setFilters({ ...NO_FILTERS, office: g.name })
                          setShowAll(false)
                        }}
                        className={`mt-1.5 mr-3 border border-[var(--ks-limestone-dark)] bg-white px-3 py-1 text-[13px] font-semibold text-[var(--ks-ink-900)] ${FOCUS}`}
                      >
                        {copy.reportGroupFocus}
                      </button>
                    ) : null}
                    {g.groupId ? (
                      <Link href={overlapList.find((o) => o.id === g.groupId)!.href} className={`mt-1 inline-block text-sm ${LINK}`}>
                        {copy.reportGroupReview}
                      </Link>
                    ) : null}
                  </th>
                </tr>
                {g.rows.map((i, n) => (
                  <Fragment key={i.id}>
                  <tr data-report-idea={i.id}>
                    {mock && copy.reportRankLabel ? (
                      <td className={TD}>
                        <span
                          data-rank
                          aria-label={fill(copy.reportRankLabel, { n: n + 1 })}
                          className="inline-block min-w-[34px] rounded-[3px] bg-[var(--ks-limestone)] px-1.5 py-1 text-center font-mono text-xs font-bold text-[var(--ks-ink-900)]"
                        >
                          {`#${n + 1}`}
                        </span>
                      </td>
                    ) : null}
                    <th scope="row" className={`${TD} text-left font-normal`}>
                      <div className="flex items-start gap-2">
                        {mock && copy.reportIdeaOpen ? (
                          <button
                            type="button"
                            aria-expanded={opened.has(i.id)}
                            aria-label={fill(opened.has(i.id) ? copy.reportIdeaClose : copy.reportIdeaOpen, { title: i.title })}
                            onClick={() => toggleOpen(i.id)}
                            className={`mt-0.5 shrink-0 ${FOCUS}`}
                          >
                            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                              <path d={opened.has(i.id) ? "M3 5l4 4 4-4" : "M5 3l4 4-4 4"} fill="none" stroke="var(--ks-ink-900)" strokeWidth="1.75" />
                            </svg>
                          </button>
                        ) : null}
                        <div>
                          <Link href={i.href} className={`font-semibold ${LINK}`}>
                            {i.title}
                          </Link>
                          {mock && copy.reportIdeaSubmitted ? (
                            <div className="mt-[3px] text-xs text-[var(--ks-ink-700)]">
                              {[i.program, fill(copy.reportIdeaSubmitted, { date: i.submitted }), i.inOverlap ? copy.reportIdeaInOverlap : ""]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          ) : (
                            i.program && <div className="mt-[3px] text-xs text-[var(--ks-ink-700)]">{i.program}</div>
                          )}
                        </div>
                      </div>
                    </th>
                    <td className={TD}>{mock ? <SquareTag tone={statusTone(i.statusKey)}>{i.status}</SquareTag> : i.status}</td>
                    <td className={TD}>
                      <SquareTag tone={riskTone(i.riskLevel)}>{i.risk}</SquareTag> <span className="text-[13px]">{i.reason}</span>
                    </td>
                    <td className={`${TD} font-mono text-[13px]`}>{i.days}</td>
                    <td className={`${TD} text-[13px]`}>{i.decidedBy}</td>
                    <td className={`${TD} text-[13px]`}>{i.priority.text}</td>
                  </tr>
                  {mock && opened.has(i.id) ? (
                    <tr data-report-detail={i.id}>
                      <td colSpan={7} className="border-b border-[var(--ks-limestone)] bg-[var(--ks-limestone)] px-6 pb-5 pt-2">
                        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-8 gap-y-4">
                          {(
                            [
                              [copy.reportDetailWhat, i.detail.what || copy.reportDetailNone],
                              [copy.reportDetailWho, i.detail.who || copy.reportDetailNone],
                              [
                                i.riskLevel === "unknown" ? copy.reportDetailRiskNone : fill(copy.reportDetailRisk, { risk: i.risk.toLowerCase() }),
                                i.reason,
                              ],
                              [copy.reportDetailMeasure, i.detail.measure || copy.reportDetailMeasureNone],
                              [copy.reportDetailReviewer, i.decidedBy],
                            ] as const
                          ).map(([label, value]) => (
                            <div key={label}>
                              <dt className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{label}</dt>
                              <dd className="m-0 text-sm leading-[1.45] text-[var(--ks-ink-900)]">{value}</dd>
                            </div>
                          ))}
                          <div>
                            <dt className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]">{copy.reportDetailNext}</dt>
                            <dd className="m-0 text-sm">
                              <Link href={i.href} className={LINK}>
                                {copy.reportDetailNextLink}
                              </Link>
                            </dd>
                          </div>
                        </dl>
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                ))}
              </tbody>
            ))}
          </Table>
        )}
        {filtered.length > FIRST_ROWS ? (
          <button type="button" onClick={() => setShowAll((v) => !v)} className={`w-fit text-sm ${LINK}`}>
            {showAll ? fill(copy.reportShowFewer, { count: FIRST_ROWS }) : fill(copy.reportShowAll, { count: filtered.length })}
          </button>
        ) : null}
      </section>

      {note ?? (
        <section aria-label={copy.reportNoteTitle} className="flex flex-col gap-3.5">
          <SectionTitle title={copy.reportNoteTitle} context={copy.reportNoteContext} />
        </section>
      )}
      {briefing}

      <footer className="border-t border-[var(--ks-limestone-dark)] pt-4 text-xs text-[var(--ks-ink-700)]">
        {fill(copy.reportFooter, { date: preparedOn })}
        {data.demo ? ` ${copy.reportFooterDemo}` : ""}
      </footer>
    </div>
  )
}

function OfficeLine({ row, copy }: { row: OfficeRow; copy: Copy }) {
  if (row.ideas === 0) {
    return (
      <tr>
        <th scope="row" className={`${TD} text-left font-bold`}>{row.label}</th>
        <td className={`${TD} text-[var(--ks-ink-700)]`} colSpan={6}>
          {copy.reportOfficesNone}
        </td>
      </tr>
    )
  }
  return (
    <tr>
      <th scope="row" className={`${TD} text-left font-bold`}>{row.label}</th>
      <td className={`${TD} font-mono`}>{row.ideas}</td>
      <td className={`${TD} font-mono`}>{row.highRisk}</td>
      <td className={`${TD} font-mono`}>{row.inReview}</td>
      <td className={`${TD} font-mono`}>{row.decided}</td>
      <td className={`${TD} font-mono`}>{row.medianDays ?? "–"}</td>
      <td className={TD}>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <Bar percent={row.share * 100} />
          </div>
          <span className="font-mono text-xs">{Math.round(row.share * 100)}%</span>
        </div>
      </td>
    </tr>
  )
}
