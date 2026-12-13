"use client"

// RD-4 member cards (mock A2 Cluster) — one card per cluster member, current
// lead first. Exported so RD-6 (issue #206, reviewer-path step 1) can reuse
// it alongside ClusterDecision.

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { combineCopy } from "@/lib/combineCopy"
import { RankedTable, SquareTag } from "@/components/cockpit"
import { tenantCopy } from "@/lib/tenant/copy"
import { KindTag } from "@/components/ui/kind-tag"
import { StatusPill } from "@/components/ui/status-pill"
import type { Submission } from "@/lib/submissions"
import { getStatus, getBusinessUnit, businessUnitLabel, STATUS_ORDER, statusLabel } from "@/lib/reviewWorkflow"
import { formatKeystoneDate, submissionStatusKeystone } from "@/components/dashboard/command-center-data"

function firstSentence(s: string | undefined): string {
  const t = (s || "").trim()
  if (!t) return ""
  const m = t.match(/^.*?[.!?](\s|$)/)
  return (m ? m[0] : t).trim()
}

function scopeLine(s: Submission): string {
  return firstSentence(s.formData.useCaseDescription) || s.formData.solutionSummary || "—"
}

/** The single earliest-submitted member's id, ties broken by id for determinism. */
function oldestMemberId(members: Submission[]): string | null {
  if (members.length === 0) return null
  return members.reduce((oldest, m) =>
    m.submittedAt < oldest.submittedAt || (m.submittedAt === oldest.submittedAt && m.id < oldest.id) ? m : oldest,
  ).id
}

/** The single member furthest along STATUS_ORDER, ties broken by id for determinism. */
export function furthestAlongMemberId(members: Submission[]): string | null {
  if (members.length === 0) return null
  return members.reduce((furthest, m) => {
    const mi = STATUS_ORDER.indexOf(getStatus(m))
    const fi = STATUS_ORDER.indexOf(getStatus(furthest))
    return mi > fi || (mi === fi && m.id < furthest.id) ? m : furthest
  }).id
}

/** A member gets at most one derived tag — "This one" (RD-6, issue #207: the submission the reviewer is currently on) outranks "Furthest along", which outranks "Oldest". */
function derivedTag(id: string, oldestId: string | null, furthestId: string | null, currentSubmissionId?: string): string | null {
  if (id === currentSubmissionId) return "This one"
  if (id === furthestId) return "Furthest along"
  if (id === oldestId) return "Oldest"
  return null
}

function MemberCard({
  member,
  isLead,
  decided,
  tag,
  onSelectLead,
}: {
  member: Submission
  isLead: boolean
  decided: boolean
  tag: string | null
  onSelectLead: (id: string) => void
}) {
  const submitterName = String(member.formData.submitterName || "").trim() || "Unknown submitter"
  const copy = tenantCopy()

  return (
    <div className="flex flex-col rounded-md border border-border-subtle bg-card shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        {isLead ? (
          <KindTag>Lead if consolidated</KindTag>
        ) : decided ? (
          <span />
        ) : (
          <Button type="button" variant="ghost" size="sm" className="h-auto px-0 py-0 font-semibold" onClick={() => onSelectLead(member.id)}>
            Make lead
          </Button>
        )}
        <StatusPill status={submissionStatusKeystone(getStatus(member))}>{statusLabel(getStatus(member))}</StatusPill>
      </div>

      <div className="flex flex-1 flex-col gap-3.5 p-4">
        <p className="font-heading text-[17px] font-bold leading-[1.25] text-foreground">
          {member.formData.useCaseTitle || "Untitled idea"}
        </p>

        <div className="flex flex-col gap-2.5 text-[13px]">
          <div>
            <p className="ks-microlabel mb-0.5">{copy.overlapOfficeLabel}</p>
            <p className="text-foreground">{businessUnitLabel(getBusinessUnit(member))}</p>
          </div>
          <div>
            <p className="ks-microlabel mb-0.5">Submitted by</p>
            <p className="text-foreground">
              {submitterName} · {formatKeystoneDate(member.submittedAt)}
            </p>
          </div>
          <div>
            <p className="ks-microlabel mb-0.5">Scope</p>
            <p className="text-foreground">{scopeLine(member)}</p>
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2.5 border-t border-border-subtle pt-3">
          {tag ? <span className="text-[12px] text-muted-foreground">{tag}</span> : <span />}
          <Link href={`/submissions/${member.id}`} className="text-[13px] font-semibold text-primary hover:underline">
            Open
          </Link>
        </div>
      </div>
    </div>
  )
}

export function ClusterMembers({
  members,
  currentLeadId,
  decided,
  onSelectLead,
  currentSubmissionId,
  cockpit = false,
  decisionKind,
}: {
  /** FIX-28 (ES2): once decided, the Lead column reads Lead / Combined, or Linked when kept separate. */
  decisionKind?: "consolidated" | "keep_separate"
  members: Submission[]
  currentLeadId: string
  decided: boolean
  onSelectLead: (id: string) => void
  /** The submission the reviewer is currently viewing (RD-6, issue #207 step 1) — tagged "This one" instead of "Oldest"/"Furthest along". Omit outside the reviewer-detail process; the dedicated cluster page doesn't set it. */
  currentSubmissionId?: string
  /** NL-7 (#288): ES2 (`features.cockpitLook`) shows the same members as a K5 table. */
  cockpit?: boolean
}) {
  const oldestId = oldestMemberId(members)
  const furthestId = furthestAlongMemberId(members)
  const ordered = [...members].sort((a, b) => {
    if (a.id === currentLeadId) return -1
    if (b.id === currentLeadId) return 1
    return 0
  })

  if (cockpit) {
    return (
      <MembersTable
        members={ordered}
        currentLeadId={currentLeadId}
        decided={decided}
        decisionKind={decisionKind}
        onSelectLead={onSelectLead}
        tagFor={(id) => derivedTag(id, oldestId, furthestId, currentSubmissionId)}
      />
    )
  }

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {ordered.map((member) => (
        <MemberCard
          key={member.id}
          member={member}
          isLead={member.id === currentLeadId}
          decided={decided}
          tag={derivedTag(member.id, oldestId, furthestId, currentSubmissionId)}
          onSelectLead={onSelectLead}
        />
      ))}
    </div>
  )
}

const LINK_CLASS =
  "font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]"

/** Today's member cards, as the K5 table: same fields, same Make lead and Open controls. */
function MembersTable({
  members,
  currentLeadId,
  decided,
  decisionKind,
  onSelectLead,
  tagFor,
}: {
  decisionKind?: "consolidated" | "keep_separate"
  members: Submission[]
  currentLeadId: string
  decided: boolean
  onSelectLead: (id: string) => void
  tagFor: (id: string) => string | null
}) {
  const copy = tenantCopy()
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <RankedTable
      groups={[{ id: "members", rows: members }]}
      columns={[
        { key: "office", header: copy.overlapOfficeLabel, render: (m: Submission) => businessUnitLabel(getBusinessUnit(m)) },
        {
          key: "status",
          header: copy.listColStatus,
          render: (m: Submission) => <SquareTag tone={submissionStatusKeystone(getStatus(m))}>{statusLabel(getStatus(m))}</SquareTag>,
        },
        {
          key: "lead",
          header: copy.overlapColLead,
          render: (m: Submission) =>
            decided && decisionKind === "keep_separate" ? (
              <SquareTag tone="neutral">{combineCopy.colLinked}</SquareTag>
            ) : decided && decisionKind === "consolidated" ? (
              m.id === currentLeadId ? <SquareTag tone="info">{combineCopy.colLead}</SquareTag> : <SquareTag tone="neutral">{combineCopy.colCombined}</SquareTag>
            ) : m.id === currentLeadId ? (
              <SquareTag tone="info">Lead if consolidated</SquareTag>
            ) : decided ? null : (
              <button
                type="button"
                className={LINK_CLASS}
                onClick={(e) => {
                  stop(e)
                  onSelectLead(m.id)
                }}
                onKeyDown={stop}
              >
                Make lead
              </button>
            ),
        },
        {
          key: "open",
          header: copy.listColLink,
          width: 80,
          render: (m: Submission) => (
            <Link href={`/submissions/${m.id}`} className={LINK_CLASS} onClick={stop} onKeyDown={stop}>
              Open
            </Link>
          ),
        },
      ]}
      getRowId={(m) => m.id}
      getRank={(m) => String(members.indexOf(m) + 1)}
      getName={(m) => m.formData.useCaseTitle || "Untitled idea"}
      getReference={(m) => tagFor(m.id) ?? undefined}
      getDetails={(m) => [
        { label: "Submitted by", value: `${String(m.formData.submitterName || "").trim() || "Unknown submitter"} · ${formatKeystoneDate(m.submittedAt)}` },
        { label: "Scope", value: scopeLine(m) },
      ]}
      rankHeader={copy.listColNo}
      nameHeader={copy.clusterColIdea}
      expandAllLabel={copy.homeExpandAll}
      collapseAllLabel={copy.homeCollapseAll}
    />
  )
}
