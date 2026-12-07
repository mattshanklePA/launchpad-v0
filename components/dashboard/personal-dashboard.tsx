"use client"

// Personal Dashboard (CC-8) — the submitter-scoped Command Center landing
// view, assembled from the same CC-STYLE shell every other dashboard screen
// uses (components/dashboard/dashboard-shell.tsx), computed for a
// "personal" DashboardScope instead of department/bureau/office. Mounted at
// `/home` (app/home/page.tsx, CC-6). Re-skinned the prior ad hoc submitter
// home (retired) rather than replacing its behavior: draft detection
// (localStorage) and the start-a-new-idea action are unchanged, and "my
// ideas" is still scoped by owner email — now via `scopedSubmissions`
// (lib/dashboard/metrics.ts) so it can never disagree with what
// `getDashboardScope` resolves for this viewer.
//
// Guardrail: a submitter sees ONLY their own submissions and drafts. No
// entity-tree drilling is offered here — hierarchy is always `{ bureaus: [] }`
// — a submitter has no bureau/office roll-up to browse, unlike the
// Department/Bureau dashboards.

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useDataProvider } from "@/components/data-provider"
import { getSubmissions, type Submission } from "@/lib/submissions"
import { getSession } from "@/lib/auth"
import { formatKeystoneDate } from "@/lib/dateFormat"
import { DRAFT_FORM_KEY_BASE, scopedDraftKey, migrateLegacyDraftKeys } from "@/lib/draftStorage"
import { getTenant } from "@/lib/tenant"
import { getDashboardScope, getHierarchy } from "@/lib/dashboard/scope"
import { scopedSubmissions } from "@/lib/dashboard/metrics"
import { getStatus, getComments, statusLabel } from "@/lib/reviewWorkflow"
import { myWorkLine } from "@/lib/investmentBoard"
import { CONTINUE_DRAFT_HREF, canContinueDraft, writeRecordAsDraft } from "@/lib/serverDraftResume"
import { tenantCopy } from "@/lib/tenant/copy"
import { submissionStatusPillStatus } from "@/lib/submissionStatusPill"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { Button } from "@/components/ui/button"
import { StatusPill } from "@/components/ui/status-pill"
import { LifecycleBadge } from "@/components/ui/lifecycle-badge"
import { Card, CardContent } from "@/components/ui/card"
import { SectionTitle, SquareTag } from "@/components/cockpit"
import { getLifecycleStage, LIFECYCLE_STAGE_LABEL } from "@/lib/reviewWorkflow"
import { Plus, ArrowRight, MessageSquare, FileText, Sparkles } from "lucide-react"

function detectDraft(): { title: string } | null {
  if (typeof window === "undefined") return null
  try {
    const userId = getSession()?.userId
    migrateLegacyDraftKeys(userId)
    const raw = localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, userId))
    if (!raw) return null
    const fd = JSON.parse(raw) as Record<string, string>
    const meaningful = (fd.coreProblem || fd.useCaseTitle || fd.useCaseDescription || "").trim()
    if (!meaningful) return null
    return { title: (fd.useCaseTitle || "").trim() || "Untitled idea" }
  } catch {
    return null
  }
}

function StatusBadge({ status }: { status: ReturnType<typeof getStatus> }) {
  return <StatusPill status={submissionStatusPillStatus(status)}>{statusLabel(status)}</StatusPill>
}

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]"
const TH =
  "border-b border-[var(--ks-limestone-dark)] bg-white px-3 py-2.5 text-left font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--ks-ink-700)]"
const TD = "border-b border-[var(--ks-limestone)] p-3 align-middle text-sm text-[var(--ks-ink-900)]"

// NL-9 (#290): ES2 (features.cockpitLook) square-cornered tags, same words.
function CockpitStatusTag({ status }: { status: ReturnType<typeof getStatus> }) {
  return <SquareTag tone={submissionStatusPillStatus(status)}>{statusLabel(status)}</SquareTag>
}

export function PersonalDashboard() {
  const { loaded } = useDataProvider()
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [draft, setDraft] = useState<{ title: string } | null>(null)

  useEffect(() => {
    if (!loaded) return
    setSubmissions(getSubmissions())
    setDraft(detectDraft())
  }, [loaded])

  const tenant = getTenant()
  const router = useRouter()
  const session = getSession()
  const baseScope = getDashboardScope(session)
  // "My ideas" is always the signed-in person's own submissions, whatever their
  // role — a reviewer/admin reaches it from the sidebar's Personal item (F3-6).
  const mine = scopedSubmissions({ level: "personal", email: session?.email ?? "" }, submissions)
  const needsInfo = mine.filter((s) => getStatus(s) === "needs_info")
  const submitted = mine.filter((s) => getStatus(s) !== "needs_info")

  const cockpit = !!tenant.features.cockpitLook
  const ACTION_LINK = `inline-flex border border-[var(--ks-limestone-dark)] bg-white px-3 py-1.5 text-sm font-semibold text-[var(--ks-active-blue-dark)] hover:bg-[var(--ks-limestone)] ${FOCUS}`

  return (
    <DashboardShell
      baseScope={baseScope}
      hierarchy={baseScope.level === "personal" ? { bureaus: [] } : getHierarchy(tenant)}
      selection={null}
      onSelect={() => router.push("/home")}
      breadcrumb="My ideas"
      tenant={tenant}
    >
      {cockpit ? (
      <div className="space-y-6" data-cockpit="my-ideas">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[var(--ks-ink-700)]">Track your AI ideas through review.</p>
          <div className="flex gap-2">
            <Link href="/submit" className={ACTION_LINK}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Start a new idea
            </Link>
            <Link
              href="/submit/conversational"
              className={`inline-flex bg-[var(--ks-basalt)] px-3 py-1.5 text-sm font-semibold text-[var(--ks-chalk)] hover:opacity-90 ${FOCUS}`}
            >
              Talk to {tenant.assistantName}
            </Link>
          </div>
        </div>

        {needsInfo.length > 0 && (
          <section className="space-y-2">
            <SectionTitle title="Action needed" />
            <ul className="m-0 list-none space-y-2 p-0">
              {needsInfo.map((s) => {
                const comments = getComments(s)
                const last = comments[comments.length - 1]
                return (
                  <li
                    key={s.id}
                    className="flex items-start justify-between gap-3 border border-[var(--ks-limestone-dark)] border-l-4 border-l-[var(--ks-alert)] bg-white p-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--ks-ink-900)]">{s.formData.useCaseTitle || "Untitled idea"}</div>
                      {last && (
                        <div className="mt-1 text-sm text-[var(--ks-ink-700)]">
                          <MessageSquare className="mr-1 -mt-0.5 inline h-3.5 w-3.5" aria-hidden="true" />
                          {last.authorName}: &ldquo;{last.body}&rdquo;
                        </div>
                      )}
                    </div>
                    <Link href={`/submissions/${s.id}`} className={ACTION_LINK}>
                      Open
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {draft && (
          <section className="space-y-2">
            <SectionTitle title="In progress" />
            <div className="flex items-center justify-between gap-3 border border-[var(--ks-limestone-dark)] bg-white p-3">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--ks-ink-700)]" aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-[var(--ks-ink-900)]">{draft.title}</span>
                <SquareTag tone="neutral">Draft</SquareTag>
              </div>
              <Link href="/submit?resume=1" className={ACTION_LINK}>
                Resume
              </Link>
            </div>
          </section>
        )}

        <section className="space-y-2">
          <SectionTitle title="Submitted" />
          {submitted.length === 0 ? (
            <div className="border border-[var(--ks-limestone-dark)] bg-white p-6 text-center text-sm text-[var(--ks-ink-700)]">
              No submitted ideas yet. Start one above.
            </div>
          ) : (
            <div className="overflow-x-auto border border-[var(--ks-limestone-dark)] bg-white">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={TH}>Idea</th>
                    <th className={TH}>Submitted</th>
                    <th className={TH}>Stage</th>
                    <th className={TH}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {submitted.map((s) => (
                    <tr key={s.id}>
                      <td className={TD}>
                        <Link
                          href={`/submissions/${s.id}`}
                          className={`font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline ${FOCUS}`}
                        >
                          {s.formData.useCaseTitle || "Untitled idea"}
                        </Link>
                        {canContinueDraft(s, session?.email, tenant) ? (
                          <div className="mt-2">
                            <Link
                              href={CONTINUE_DRAFT_HREF}
                              data-testid="continue-draft"
                              className={ACTION_LINK}
                              onClick={() => writeRecordAsDraft(s, session?.userId)}
                            >
                              Continue
                            </Link>
                          </div>
                        ) : null}
                        {tenant.features.investmentBoard === true && myWorkLine(s, tenantCopy(tenant)) ? (
                          <p data-testid="my-work-line" className="m-0 mt-2 rounded-[5px] bg-[var(--surface-canvas,var(--ks-chalk))] px-3 py-2.5 text-sm font-normal text-[var(--ks-ink-900)]">{myWorkLine(s, tenantCopy(tenant))}</p>
                        ) : null}
                      </td>
                      <td className={`${TD} text-[var(--ks-ink-700)]`}>{formatKeystoneDate(s.submittedAt)}</td>
                      <td className={TD}>
                        <SquareTag tone="info">{getLifecycleStage(s) === "use_case" ? tenantCopy(tenant).stageClearedLabel : LIFECYCLE_STAGE_LABEL.idea}</SquareTag>
                      </td>
                      <td className={TD}>
                        <CockpitStatusTag status={getStatus(s)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      ) : (
      <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="ks-page-title text-foreground">My ideas</h1>
          <p className="text-sm text-muted-foreground">Track your AI ideas through review.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/submit">
              <Plus className="w-4 h-4 mr-2" />
              Start a new idea
            </Link>
          </Button>
          <Button asChild>
            <Link href="/submit/conversational">
              <Sparkles className="w-4 h-4 mr-2" />
              Talk to {tenant.assistantName}
            </Link>
          </Button>
        </div>
      </div>

      {needsInfo.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Action needed</h2>
          <div className="space-y-2">
            {needsInfo.map((s) => {
              const comments = getComments(s)
              const last = comments[comments.length - 1]
              return (
                <Card key={s.id} className="border-red-200 border-l-4 border-l-red-500 shadow-none">
                  <CardContent className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <div className="font-medium text-sm">{s.formData.useCaseTitle || "Untitled idea"}</div>
                      {last && (
                        <div className="text-sm text-muted-foreground mt-1">
                          <MessageSquare className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                          {last.authorName}: &ldquo;{last.body}&rdquo;
                        </div>
                      )}
                    </div>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/submissions/${s.id}`}>Open</Link>
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>
      )}

      {draft && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">In progress</h2>
          <Card className="shadow-none">
            <CardContent className="flex items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <span className="font-medium text-sm truncate">{draft.title}</span>
                <StatusPill status="neutral">Draft</StatusPill>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/submit?resume=1">Resume</Link>
              </Button>
            </CardContent>
          </Card>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Submitted</h2>
        {submitted.length === 0 ? (
          <Card className="shadow-none">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              No submitted ideas yet. Start one above.
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-none divide-y p-0">
            {submitted.map((s) => (
              <Link
                key={s.id}
                href={`/submissions/${s.id}`}
                className="flex items-center justify-between gap-3 p-3 hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{s.formData.useCaseTitle || "Untitled idea"}</div>
                  <div className="text-xs text-muted-foreground">
                    Submitted {formatKeystoneDate(s.submittedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <LifecycleBadge submission={s} />
                  <StatusBadge status={getStatus(s)} />
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </Card>
        )}
      </section>
      </div>
      )}
    </DashboardShell>
  )
}
