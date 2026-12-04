"use client"

// FIX-27 (ES2): the look-alike groups, as a page. A decision on a group's screen
// returns here with that group marked Decided, so the next group is one click
// away. Same list, same rows and same links as the dialog My work and the
// Portfolio report open. Other sites have no groups page and go home.

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { RequireAuth } from "@/components/auth/require-auth"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { useDataProvider } from "@/components/data-provider"
import { CockpitDrilldownTable } from "@/components/dashboard/kpi-card"
import { drilldownHeading, drilldownFooterHint } from "@/components/dashboard/kpi-card-data"
import { SectionTitle } from "@/components/cockpit/section-title"
import { getSubmissions, type Submission } from "@/lib/submissions"
import { getSession } from "@/lib/auth"
import { getDashboardScope } from "@/lib/dashboard/scope"
import { getKpiDrilldown } from "@/lib/dashboard/drilldown"
import { getTenant } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"

function GroupsPageInner() {
  const { loaded } = useDataProvider()
  const router = useRouter()
  const tenant = getTenant()
  const enabled = !!tenant.features.cockpitLook
  const [submissions, setSubmissions] = useState<Submission[]>([])

  useEffect(() => {
    if (loaded) setSubmissions(getSubmissions())
  }, [loaded])
  useEffect(() => {
    if (!enabled) router.replace("/home")
  }, [enabled, router])

  if (!enabled || !loaded) return null

  const scope = getDashboardScope(getSession())
  const items = getKpiDrilldown(scope, submissions, tenant).duplicates
  const label = tenantCopy(tenant).duplicatesLabel

  return (
    <DashboardShell baseScope={scope} hierarchy={{ bureaus: [] }} selection={null} onSelect={() => {}} breadcrumb={label}>
      <div className="flex flex-col gap-4">
        <SectionTitle title={drilldownHeading(items)} context={label} />
        {items.length === 0 ? (
          <p className="text-sm text-[var(--ks-ink-700)]">{tenantCopy(tenant).nothingNeedsAttention}</p>
        ) : (
          <CockpitDrilldownTable items={items} groupsOnly />
        )}
        <p className="text-[12.5px] text-[var(--ks-ink-700)]">{drilldownFooterHint("duplicates", tenant)}</p>
      </div>
    </DashboardShell>
  )
}

export default function GroupsPage() {
  return (
    <RequireAuth requireRole={["admin", "reviewer"]}>
      <GroupsPageInner />
    </RequireAuth>
  )
}
