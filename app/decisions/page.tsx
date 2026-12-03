"use client"

import { useEffect, useState } from "react"
import { RequireAuth } from "@/components/auth/require-auth"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { DecisionCenter, decisionHeadline } from "@/components/admin/decision-center"
import { useDataProvider } from "@/components/data-provider"
import { getSubmissions, type Submission } from "@/lib/submissions"
import { decisionCenterCandidates } from "@/lib/decisionCenter"
import { getSession } from "@/lib/auth"
import { getDashboardScope } from "@/lib/dashboard/scope"
import { getTenant } from "@/lib/tenant"
import { InvestmentBoard } from "@/components/admin/investment-board"
import { boardFiltersFromQuery, boardIdeas } from "@/lib/investmentBoard"
import { getCachedUsers } from "@/lib/dataCache"
import { personFromUser } from "@/lib/nextSteps"

function DecisionsPageInner() {
  const { loaded } = useDataProvider()
  const [submissions, setSubmissions] = useState<Submission[]>([])

  useEffect(() => {
    if (loaded) {
      const s = getSession()
      const viewer = s ? { role: s.role, email: s.email, businessUnit: s.businessUnit, office: s.office } : null
      setSubmissions(decisionCenterCandidates(getSubmissions(), viewer))
    }
  }, [loaded])

  const [initialFilters] = useState(() => (typeof window === "undefined" ? {} : boardFiltersFromQuery(new URLSearchParams(window.location.search))))
  const board = getTenant().features.investmentBoard === true
  const session = getSession()
  return (
    <DashboardShell
      baseScope={getDashboardScope(getSession())}
      hierarchy={{ bureaus: [] }}
      selection={null}
      onSelect={() => {}}
      breadcrumb="Decision Center"
      title={!board && getTenant().features.cockpitLook ? decisionHeadline(submissions.length) : undefined}
    >
      {board ? (
        <InvestmentBoard
          submissions={boardIdeas(submissions)}
          initialFilters={initialFilters}
          viewer={{ role: session?.role ?? "", email: session?.email, name: session?.name }}
          people={getCachedUsers().map((u) => personFromUser(u, getTenant()))}
        />
      ) : (
        <DecisionCenter submissions={submissions} headingLevel="h1" />
      )}
    </DashboardShell>
  )
}

export default function DecisionsPage() {
  return (
    <RequireAuth requireRole={["admin", "reviewer"]}>
      <DecisionsPageInner />
    </RequireAuth>
  )
}
