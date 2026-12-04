"use client"

// RD-4 footer decision card (mock A2 Cluster) — the same
// buildRationalizationPatch + patchSubmissionFormData write
// components/admin/rationalization-panel.tsx uses, lifted into
// lib/rationalizationActions.ts so neither surface duplicates the write.
// Exported so RD-6 (issue #206, reviewer-path step 1) can reuse it.

import { getTenant } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import type { Submission } from "@/lib/submissions"
import { getSession } from "@/lib/auth"
import type { RationalizationCluster, RationalizationDecision, Rationalization } from "@/lib/rationalization"
import { applyRationalizationDecision, undoRationalizationDecision } from "@/lib/rationalizationActions"
import { CompareFullTextDialog } from "@/components/clusters/cluster-signals"
import { spellCount } from "@/components/dashboard/command-center-data"

export function ClusterDecision({
  cluster,
  members,
  decision,
  leadId,
  onDecided,
  onRecorded,
  cockpit = false,
}: {
  cluster: RationalizationCluster
  members: Submission[]
  decision: Rationalization | undefined
  /** The tentative (pre-decision) or recorded (post-decision) lead's submission id. */
  leadId: string
  onDecided: () => void | Promise<void>
  /** FIX-27 (ES2): runs after a keep-separate or consolidate is recorded (not after an undo). */
  onRecorded?: () => void
  /** MOCK-4 (ES2): "Your choice" panel with Keep separate and link, Make one the lead, Compare the full text. */
  cockpit?: boolean
}) {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  const count = cluster.memberIds.length
  const lead = members.find((m) => m.id === leadId)
  const leadTitle = lead?.formData.useCaseTitle || "the lead use case"
  const otherCount = count - 1

  const decide = async (nextDecision: RationalizationDecision) => {
    setBusy(true)
    try {
      const session = getSession()
      await applyRationalizationDecision(cluster, nextDecision, {
        leadSubmissionId: nextDecision === "consolidated" ? leadId : undefined,
        decidedBy: session?.name || session?.email || "Reviewer",
        decidedAt: new Date().toISOString(),
      })
      await onDecided()
      toast({
        title: nextDecision === "consolidated" ? "Consolidated into lead" : "Kept separate and linked",
        description: tenantCopy(getTenant()).decisionClearsHold.replace("{count}", String(count)),
      })
      onRecorded?.()
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Couldn't record the decision",
        description: error instanceof Error ? error.message : "Something went wrong. Try again.",
      })
    } finally {
      setBusy(false)
    }
  }

  const undo = async () => {
    setBusy(true)
    try {
      await undoRationalizationDecision(cluster)
      await onDecided()
      toast({ title: "Decision undone", description: `The cluster is ${tenantCopy(getTenant()).pendingDecisionPhrase} again.` })
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Couldn't undo the decision",
        description: error instanceof Error ? error.message : "Something went wrong. Try again.",
      })
    } finally {
      setBusy(false)
    }
  }

  if (cockpit) {
    const copy = tenantCopy(getTenant())
    return (
      <div data-overlap-choice="" className="flex flex-col gap-3 border border-[var(--ks-limestone-dark)] bg-white p-5">
        <p className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{copy.overlapChoiceTitle}</p>
        <p className="m-0 text-[14px] text-[var(--ks-ink-700)]">{copy.overlapChoiceBody.replace("{n}", spellCount(count).toLowerCase())}</p>
        <div className="flex flex-wrap gap-3">
          {decision ? (
            <Button type="button" variant="secondary" disabled={busy} onClick={undo}>
              Undo decision
            </Button>
          ) : (
            <>
              <Button type="button" disabled={busy} onClick={() => decide("keep_separate")}>
                {copy.overlapKeep}
              </Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => decide("consolidated")}>
                {copy.overlapLead}
              </Button>
            </>
          )}
          <CompareFullTextDialog
            members={members}
            trigger={
              <Button type="button" variant="secondary">
                {copy.overlapCompare}
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-4 rounded-md border border-border-subtle bg-card p-5 shadow-sm sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-bold text-foreground">Your call. Either choice clears the block on all {spellCount(count).toLowerCase()}.</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Keeping them separate records the overlap and leaves each program office its own approval. Consolidating makes{" "}
          {leadTitle} the lead and links the other{otherCount === 1 ? "" : "s"} beneath it.
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        {decision ? (
          <Button type="button" variant="ghost" disabled={busy} onClick={undo}>
            Undo decision
          </Button>
        ) : (
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => decide("keep_separate")}>
              Keep separate and link
            </Button>
            <Button type="button" disabled={busy} onClick={() => decide("consolidated")}>
              Consolidate into lead
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
