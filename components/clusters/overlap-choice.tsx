"use client"

// FIX-28 (ES2): the choice panel on /clusters/{id}, matching
// docs/design/board/Overlap-Decide.dc.html. Combine or keep separate, a
// required one-line reason, what happens and who is told (computed from the
// real group), then confirm. A decided group shows the decision line and Undo.

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import type { Submission } from "@/lib/submissions"
import { getSession } from "@/lib/auth"
import { getCachedUsers } from "@/lib/dataCache"
import type { Rationalization, RationalizationCluster } from "@/lib/rationalization"
import { getBusinessUnit } from "@/lib/reviewWorkflow"
import { canUndoToday, checkReason, shortOffice, whoIsTold } from "@/lib/combine"
import { combineCopy as C, fill, allOf } from "@/lib/combineCopy"
import { sendCombine } from "@/lib/combineClient"
import { spellCount, formatKeystoneDate } from "@/components/dashboard/command-center-data"
import { furthestAlongMemberId } from "@/components/clusters/cluster-members"
import { CompareFullTextDialog } from "@/components/clusters/cluster-signals"
import { tenantCopy } from "@/lib/tenant/copy"

const titleOf = (s: Submission) => String(s.formData.useCaseTitle || "").trim() || s.id
const personOf = (s: Submission) => String(s.formData.submitterName || "").trim() || "Unknown"

export function decisionLine(d: Rationalization): string {
  const reason = (d.reason ?? "").trim()
  const vars = { by: d.decidedBy, date: formatKeystoneDate(d.decidedAt), reason }
  if (d.decision === "consolidated") return fill(reason ? C.decidedCombined : C.decidedCombinedNoReason, vars)
  return fill(reason ? C.decidedSeparate : C.decidedSeparateNoReason, vars)
}

export function OverlapChoice({
  cluster,
  members,
  decision,
  leadId,
  onSelectLead,
  onDecided,
  onRecorded,
}: {
  /** The lead the page holds (shared with the ideas table's "Make lead"). */
  leadId: string
  onSelectLead: (id: string) => void
  cluster: RationalizationCluster
  members: Submission[]
  decision: Rationalization | undefined
  onDecided: () => void | Promise<void>
  /** FIX-43: called with the combined idea's id after a combine, nothing after keep separate. */
  onRecorded?: (combinedId?: string) => void
}) {
  const { toast } = useToast()
  const copy = tenantCopy()
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<"combine" | "separate">("combine")
  const suggestedId = furthestAlongMemberId(members) ?? members[0]?.id ?? ""
  const lead = members.find((m) => m.id === leadId) ?? members[0]
  const [title, setTitle] = useState<string | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [toldAfter, setToldAfter] = useState<{ name: string; why: string }[] | null>(null)

  const session = getSession()
  const me = (session?.email || "").toLowerCase()
  const n = members.length
  const combine = mode === "combine"
  const name = title ?? (lead ? titleOf(lead) : "")

  const told = whoIsTold({ members, users: getCachedUsers(), decision: combine ? "consolidated" : "keep_separate", leadId: lead?.id, decidedByEmail: me })

  const happens = combine
    ? [
        `A combined idea is created: "${name}", owned by ${shortOffice(getBusinessUnit(lead))}, listing ${allOf(n, spellCount(n).toLowerCase())} offices and their users.`,
        `Its problem, users, data and benefits bring together the ${spellCount(n).toLowerCase()} ideas, each line marked with the office it came from.`,
        `It goes to the ${shortOffice(getBusinessUnit(lead))} reviewer as one idea. Answers already given on the lead idea come across as drafts to confirm.`,
        `The ${spellCount(n).toLowerCase()} ideas close as "Combined into" the new idea: read only, still searchable, counted once in every total.`,
      ]
    : [
        "Each idea keeps its own review and its own decision.",
        `Each record gets a "Linked ideas" panel naming ${n === 2 ? "the other idea" : `the other ${spellCount(n - 1).toLowerCase()}`}, with this decision and reason.`,
        `The hold on approval lifts for ${allOf(n, spellCount(n).toLowerCase())}${n === 2 ? " ideas" : ""}.`,
        `The report counts ${spellCount(n).toLowerCase()} ideas, shown as linked.`,
      ]

  const run = async (action: "combine" | "keep_separate" | "undo") => {
    if (action !== "undo") {
      const bad = checkReason(reason)
      if (bad) return setError(bad)
    }
    setError(null)
    setBusy(true)
    try {
      const answer = await sendCombine({ action, clusterId: cluster.id, leadId: lead?.id, title: name, reason })
      await onDecided()
      if (action === "undo") {
        toast({ title: "Decision undone", description: `${C.toldAfter.replace("{n}", String(answer.told.length))}.` })
      } else {
        setToldAfter(answer.told)
        toast({ title: C.toldAfter.replace("{n}", String(answer.told.length)), description: answer.told.map((t) => t.name).join(", ") })
        onRecorded?.(action === "combine" ? answer.combinedId : undefined)
      }
    } catch (e) {
      toast({ variant: "destructive", title: "Couldn't record the decision", description: e instanceof Error ? e.message : "Something went wrong. Try again." })
    } finally {
      setBusy(false)
    }
  }

  const box = "flex flex-col gap-3 border border-[var(--ks-limestone-dark)] bg-white p-5"
  const head = (
    <>
      <p className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{C.choiceTitle}</p>
      <p className="m-0 text-[14px] text-[var(--ks-ink-700)]">{n === 2 ? C.choiceLeadTwo : fill(C.choiceLead, { n: spellCount(n).toLowerCase() })}</p>
    </>
  )

  if (decision) {
    const mayUndo =
      decision.decision === "keep_separate" ||
      !(decision.decidedByEmail) ||
      (decision.decidedByEmail.toLowerCase() === me && canUndoToday(decision.decidedAt))
    return (
      <div data-overlap-choice="" data-overlap-decided="" className={box}>
        <p className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{decision.decision === "consolidated" ? C.combineTitle : C.separateTitle}</p>
        <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">{decisionLine(decision)}</p>
        {toldAfter && (
          <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">
            {fill(C.toldAfter, { n: toldAfter.length })}: {toldAfter.map((t) => t.name).join(", ")}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          {mayUndo && (
            <Button type="button" variant="secondary" disabled={busy} onClick={() => run("undo")}>
              {decision.decision === "consolidated" ? C.undoCombine : C.undo}
            </Button>
          )}
        </div>
      </div>
    )
  }

  const option = (key: "combine" | "separate", title: string, body: string) => {
    const on = mode === key
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setMode(key)}
        className={`flex flex-1 basis-[260px] flex-col gap-1 p-4 text-left ${on ? "border-2 border-[var(--ks-active-blue-dark)] bg-[#eef6fb]" : "border border-[var(--ks-limestone-dark)] bg-white"}`}
      >
        <span className="font-heading text-[15px] font-bold text-[var(--ks-ink-900)]">{title}</span>
        <span className="text-[13.5px] text-[var(--ks-ink-700)]">{body}</span>
      </button>
    )
  }

  return (
    <div data-overlap-choice="" className={box}>
      {head}
      <div className="flex flex-wrap gap-3">
        {option("combine", C.combineTitle, fill(C.combineBody, { n: spellCount(n).toLowerCase() }))}
        {option("separate", C.separateTitle, n === 2 ? C.separateBodyTwo : fill(C.separateBody, { others: spellCount(n - 1).toLowerCase() }))}
      </div>

      {combine && (
        <>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="text-[14px] font-bold text-[var(--ks-ink-900)]">
              {C.whichLeads} <span className="font-normal text-[var(--ks-ink-700)]">{C.whichLeadsHelp}</span>
            </legend>
            {members.map((m) => (
              <label key={m.id} className={`flex cursor-pointer items-start gap-2 p-3 text-[14px] ${leadId === m.id ? "border-2 border-[var(--ks-active-blue-dark)]" : "border border-[var(--ks-limestone-dark)]"}`}>
                <input type="radio" name="overlap-lead" checked={leadId === m.id} onChange={() => { onSelectLead(m.id); setTitle(null) }} className="mt-1" />
                <span>
                  <span className="font-semibold">{titleOf(m)}</span>
                  <span className="block text-[13px] text-[var(--ks-ink-700)]">
                    {shortOffice(getBusinessUnit(m))} · {personOf(m)}
                    {m.id === suggestedId ? ` · ${C.suggestedLead}` : ""}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 text-[14px] font-bold text-[var(--ks-ink-900)]">
            {C.nameLabel}
            <Input value={name} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </>
      )}

      <label className="flex flex-col gap-1 text-[14px] font-bold text-[var(--ks-ink-900)]">
        {C.reasonLabel}
        <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!error} />
        {error && <span role="alert" className="text-[13px] font-normal text-[var(--ks-alert,#b3261e)]">{error}</span>}
      </label>

      <div className="border-t border-[var(--ks-limestone-dark)] pt-3">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-[var(--ks-ink-700)]">{C.happensTitle}</p>
        <ol className="m-0 mt-1 list-decimal pl-5 text-[14px] text-[var(--ks-ink-900)]">
          {happens.map((h) => <li key={h}>{h}</li>)}
        </ol>
      </div>
      <div className="border-t border-[var(--ks-limestone-dark)] pt-3">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-[var(--ks-ink-700)]">
          {told.length === 1 ? C.toldTitleOne : fill(C.toldTitle, { n: told.length })}
        </p>
        <ul className="m-0 mt-1 list-none p-0 text-[14px] text-[var(--ks-ink-900)]">
          {told.map((t) => (
            <li key={t.email}><span className="font-semibold">{t.name}</span> · {t.why}</li>
          ))}
        </ul>
        <p className="m-0 mt-1 text-[13px] text-[var(--ks-ink-700)]">{C.toldChannel}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={busy} onClick={() => run(combine ? "combine" : "keep_separate")}>
          {combine ? C.confirmCombine : C.confirmSeparate}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => { setReason(""); setError(null); setTitle(null) }}>
          {C.cancel}
        </Button>
        <CompareFullTextDialog members={members} trigger={<Button type="button" variant="secondary">{copy.overlapCompare}</Button>} />
      </div>
      <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">{C.keptOnEveryRecord}</p>
    </div>
  )
}
