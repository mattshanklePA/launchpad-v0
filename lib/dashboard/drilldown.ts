// KPI drill-down data layer (Roadmap #26) — per-card underlying-item lists for
// the Department Dashboard KPI row (`components/dashboard/kpi-card.tsx`,
// assembled by `buildKpiCards` in `department-dashboard-data.ts`). Today those
// cards show a count only; this module answers "which submissions make up
// that count" without inventing a second data model. Every predicate here is
// imported straight from `lib/dashboard/metrics.ts` (the KPI cards' own source
// of truth) rather than re-implemented, so a drill-down list can never
// disagree with the count on the card it explains. No UI change — this is the
// selector the hover/click follow-up will call.

import type { Submission } from "@/lib/submissions"
import { getStatus, getBusinessUnit, businessUnitLabel, statusLabel } from "@/lib/reviewWorkflow"
import { determineHighImpact } from "@/lib/highImpactDetermination"
import { getBureauSignoff } from "@/lib/bureauSignoff"
import { determineReportability } from "@/lib/ombReportability"
import { determineConsolidation } from "@/lib/ombConsolidation"
import { clusterDuplicates, isRationalizationPending, tenantHasBureauTier, overlapGroupName } from "@/lib/rationalization"
import { resolveRmfProfile } from "@/lib/rmfProfileReview"
import { getTenant, type TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import type { DashboardScope } from "@/lib/dashboard/scope"
import { scopedSubmissions, readinessBucket } from "@/lib/dashboard/metrics"
import { timeToDecision, formatDays } from "@/lib/timeToDecision"

/** One underlying submission behind a KPI count — the compact view model every non-cluster KPI list shares. */
export type KpiDrilldownItem = {
  id: string
  title: string
  bureau: string
  bureauLabel: string
  stage: string
  /** Card-specific value: high-impact rationale, reportability reason + consolidation status, readiness bucket, pipeline status, or sign-off info. */
  cardField: string
}

/** A cross-bureau duplicate cluster behind the `duplicates` KPI count — cluster-shaped, so it carries every member id rather than standing in for a single submission. */
export type DuplicateClusterDrilldownItem = KpiDrilldownItem & {
  memberIds: string[]
}

export type KpiDrilldown = {
  pipeline: KpiDrilldownItem[]
  readiness: KpiDrilldownItem[]
  "high-impact": KpiDrilldownItem[]
  "omb-reportable": KpiDrilldownItem[]
  /** Ideas whose reportability needs a human look (`status === "review"`) — the list behind the Action Center's "N need a reportability review" row. */
  "omb-review": KpiDrilldownItem[]
  signoff: KpiDrilldownItem[]
  duplicates: DuplicateClusterDrilldownItem[]
  rmf: KpiDrilldownItem[]
  /** Decided records with their days to decision; `[]` unless the tenant turns `features.timeToDecision` on. */
  "time-to-decision": KpiDrilldownItem[]
}

function toItem(s: Submission, cardField: string): KpiDrilldownItem {
  const bureau = getBusinessUnit(s)
  return {
    id: s.id,
    title: String((s.formData as Record<string, unknown>)?.useCaseTitle || "Untitled idea"),
    bureau,
    bureauLabel: businessUnitLabel(bureau),
    stage: statusLabel(getStatus(s)),
    cardField,
  }
}

/**
 * Per-KPI underlying-item lists for one scope, built on the exact predicates
 * `lib/dashboard/metrics.ts` uses for the matching card's count — each list's
 * length equals its `DashboardMetrics` counterpart:
 *   - `pipeline` <-> `pipelineStatusCounts(...).total`
 *   - `readiness` <-> `readinessDistribution(...).ready`
 *   - `high-impact` <-> `highImpactCount(...).count`
 *   - `omb-reportable` <-> `ombReportabilitySummary(...).reportable`
 *   - `omb-review` <-> `ombReportabilitySummary(...).review`
 *   - `signoff` <-> `awaitingSignoff(...).count`
 *   - `duplicates` <-> `crossBureauDuplicatesSummary(...).clusterCount`
 *   - `rmf` <-> `rmfRollupSummary(...).at_risk`
 * `duplicates` mirrors that summary's own scoping rule: clustering runs over
 * the full, unscoped submission set (a bureau's half of a cross-bureau
 * duplicate must still resolve even though the bureau can't see the other
 * half), then only clusters with a member in this scope are returned.
 */
export function getKpiDrilldown(
  scope: DashboardScope,
  submissions: Submission[],
  tenant: TenantConfig = getTenant(),
): KpiDrilldown {
  const rows = scopedSubmissions(scope, submissions)

  const pipeline = rows.map((s) => toItem(s, statusLabel(getStatus(s), tenant)))

  const readiness = rows.filter((s) => readinessBucket(s) === "ready").map((s) => toItem(s, "Ready"))

  const highImpact = rows
    .filter((s) => determineHighImpact(s.formData).recommendation === "yes")
    .map((s) => toItem(s, determineHighImpact(s.formData).reasons.join(" ")))

  const ombReportable = rows
    .filter((s) => determineReportability(s.formData).status === "reportable")
    .map((s) => {
      const { reason } = determineReportability(s.formData)
      const { status: consolidationStatus } = determineConsolidation(s.formData)
      return toItem(s, `${reason} (${consolidationStatus})`)
    })

  const ombReview = rows
    .filter((s) => determineReportability(s.formData).status === "review")
    .map((s) => toItem(s, determineReportability(s.formData).reason))

  const signoff = tenantHasBureauTier(tenant)
    ? rows
        .filter((s) => getStatus(s) === "approved" && !getBureauSignoff(s))
        .map((s) => toItem(s, `Awaiting ${tenant.tierLabels.unit.toLowerCase()} sign-off`))
    : []

  const clusters = clusterDuplicates(submissions, tenant)
  const inScopeIds = new Set(rows.map((s) => s.id))
  const byId = new Map(submissions.map((s) => [s.id, s]))
  const duplicates: DuplicateClusterDrilldownItem[] = clusters
    .filter((c) => c.memberIds.some((id) => inScopeIds.has(id)))
    .map((c) => {
      const lead = byId.get(c.memberIds[0])!
      const pending = isRationalizationPending(lead, clusters)
      return {
        ...toItem(lead, pending ? tenantCopy(tenant).pendingClusterField : "Decided"),
        // FIX-19: the one name every screen gives this group.
        title: overlapGroupName(c.memberIds.map((id) => byId.get(id)).filter((m): m is Submission => !!m), c.id),
        bureau: c.bureaus.join(","),
        bureauLabel: c.bureaus.map(businessUnitLabel).join(" / "),
        memberIds: c.memberIds,
      }
    })

  const rmf = rows
    .map((s) => ({ s, resolved: resolveRmfProfile(s, tenant) }))
    // ES2 (cockpitLook): the card counts at risk plus needs attention, so its list does too (NL-12, #313).
    .filter(({ resolved }) =>
      resolved.effectiveOverall === "at_risk" || (!!tenant.features?.cockpitLook && resolved.effectiveOverall === "attention"),
    )
    .map(({ s, resolved }) => toItem(s, resolved.profile.rationale))

  const timeToDecisionItems = tenant.features?.timeToDecision
    ? rows.flatMap((s) => {
        const days = timeToDecision(s)
        return days === undefined ? [] : [toItem(s, formatDays(days))]
      })
    : []

  return {
    pipeline,
    readiness,
    "high-impact": highImpact,
    "omb-reportable": ombReportable,
    "omb-review": ombReview,
    signoff,
    duplicates,
    rmf,
    "time-to-decision": timeToDecisionItems,
  }
}
