"use client"

// RD-4 header card (mock A2 Cluster, "What 'open the cluster' actually
// opens"): basalt-600 hero-style card stating the decision the whole page
// exists to support. Exported so RD-6 (issue #206, the reviewer-path "step 1
// = this cluster's decision") can reuse the same header.

import type { Submission } from "@/lib/submissions"
import { overlapGroupName, type RationalizationCluster, type Rationalization } from "@/lib/rationalization"
import { getTenant, type TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import { decisionLine } from "@/components/clusters/overlap-choice"
import { useCockpitBand } from "@/components/cockpit"
import { spellCount, formatKeystoneDate } from "@/components/dashboard/command-center-data"

/**
 * The affected-area chip label every member shares, if any — the first value
 * (in the tenant's own `affectedSystems` order) present on every member's
 * `affectedBusinessUnits`, so the pick is deterministic across renders.
 */
function sharedAffectedAreaLabel(members: Submission[], tenant: TenantConfig): string | null {
  if (members.length === 0) return null
  const memberSets = members.map((m) => new Set(m.formData.affectedBusinessUnits || []))
  const shared = tenant.affectedSystems.find((option) => memberSets.every((set) => set.has(option.value)))
  return shared?.label ?? null
}

function shortDescription(members: Submission[], tenant: TenantConfig): string {
  const shared = sharedAffectedAreaLabel(members, tenant)
  return shared ? `touch ${shared.toLowerCase()}` : tenantCopy(tenant).clusterIntroFlagged
}

export function ClusterHeader({
  cluster,
  members,
  decision,
  tenant = getTenant(),
  cockpit = false,
  reviewEyebrow,
}: {
  cluster: RationalizationCluster
  members: Submission[]
  decision: Rationalization | undefined
  tenant?: TenantConfig
  /** NL-7 (#288): ES2 (`features.cockpitLook`) shows the same eyebrow, title and sentence in the K1 band. */
  cockpit?: boolean
  /** MOCK-4 (ES2): a reviewer's "Review · place · Step 1 of n"; stands in for the pending-decision eyebrow while undecided. */
  reviewEyebrow?: string
}) {
  const count = cluster.memberIds.length
  const matchPct = Math.round(cluster.maxSimilarity * 100)

  const eyebrow = decision
    ? `Decided · ${decision.decision === "consolidated" ? "consolidated" : "kept separate"} by ${decision.decidedBy} on ${formatKeystoneDate(decision.decidedAt)}`
    : cockpit
      ? // FIX-11: on ES2 no percentage in the band; a "40% match" read as weak evidence for "one problem".
        (reviewEyebrow ?? tenantCopy(tenant).pendingDecisionLabel)
      : `${tenantCopy(tenant).pendingDecisionLabel} · ${matchPct}% match`

  // Same count word as the title (spellCount), not the numeral — a "Three ...
  // one problem" title followed by an "All 3 were flagged ... or 3 efforts"
  // explanation read as two disagreeing counts on the same card. The match
  // percentage below is genuinely numeric data and stays a digit.
  const countWord = spellCount(count).toLowerCase()
  const title = `${spellCount(count)} use cases, one problem`
  const explanation = `All ${countWord} ${shortDescription(members, tenant)}. Decide whether they are one effort with a lead, or ${countWord} efforts that stay separate. Neither choice touches the submissions themselves.`

  // NL-10 (#311): on ES2 the page band carries the eyebrow and title; the sentence stays in the page.
  // MOCK-4: undecided, the band asks the question the screen exists to answer; decided keeps the count title.
  const copy = tenantCopy(tenant)
  const cockpitTitle = decision ? `${spellCount(count)} ideas, one problem` : copy.overlapBandTitle.replace("{n}", countWord)
  useCockpitBand(cockpit ? { eyebrow: eyebrow.toUpperCase(), title: cockpitTitle } : null)
  if (cockpit) {
    // FIX-28 (ES2): a decided group reads as decided: one line naming the decision, who, when and why.
    if (decision) {
      return <p data-cockpit="cluster-explanation" className="m-0 max-w-[68ch] text-[15px] leading-[1.55] text-[var(--ks-ink-900)]">{decisionLine(decision)}</p>
    }
    const intro = copy.overlapIntro
      .replace("{offices}", spellCount(cluster.bureaus.length))
      .replace("{name}", overlapGroupName(members, cluster.id))
      .replace("{n}", countWord)
    return <p data-cockpit="cluster-explanation" className="m-0 max-w-[68ch] text-[15px] leading-[1.55] text-[var(--ks-ink-900)]">{intro}</p>
  }

  return (
    <div className="space-y-2.5 rounded-lg bg-keystone-basalt600 p-6 text-keystone-chalk shadow-sm">
      <p className="ks-microlabel text-keystone-amberLight">{eyebrow}</p>
      <h1 className="font-heading text-[31px] font-black leading-[1.1] tracking-[-0.024em] text-white">{title}</h1>
      <p className="max-w-[68ch] text-[15px] leading-relaxed text-white/75">{explanation}</p>
    </div>
  )
}
