"use client"

// FIX-28 (ES2): the panels an overlap decision adds to records.
//   MemberCombinedRecord   Member-Record.dc.html, "If combined" (read only)
//   LinkedIdeasPanel       Member-Record.dc.html, "If kept separate"
//   CombinedIdeaPanels     Combined-Record.dc.html (Combined from n ideas, the combined idea, drafts, history)
// Rendered only where the site has a combine (features.cockpitLook); the record
// page decides, from data only a combine writes (`combinedInto`, `linkedIdeas`, `combinedFrom`).

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/use-toast"
import type { Submission } from "@/lib/submissions"
import { getSubmissions, patchSubmissionFormData } from "@/lib/submissions"
import { canOpenSubmissionLink } from "@/lib/visibleLink"
import { getSession } from "@/lib/auth"
import { canUndoToday, COMBINE_LINE_FIELDS, shortOffice } from "@/lib/combine"
import { combineCopy as C, fill } from "@/lib/combineCopy"
import { sendCombine } from "@/lib/combineClient"
import { getBusinessUnit, getStatus, statusLabel } from "@/lib/reviewWorkflow"
import { formatKeystoneDate } from "@/components/dashboard/command-center-data"

type Fd = Record<string, any>
const fd = (s: Submission) => s.formData as unknown as Fd
const panel = "flex flex-col gap-2 border border-[var(--ks-limestone-dark)] bg-white p-5"
const micro = "m-0 text-[12px] font-bold uppercase tracking-wide text-[var(--ks-ink-700)]"
const link = "font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline"
const dateOf = (iso: string) => formatKeystoneDate(iso)

export function MemberCombinedRecord({ sub }: { sub: Submission }) {
  const into = fd(sub).combinedInto as Fd
  const office = shortOffice(getBusinessUnit(sub))
  const asked = fd(sub).rationalization?.decidedByEmail as string | undefined
  // FIX-44: someone who cannot open the combined idea (another office's reviewer) gets its name, not a link.
  const canOpen = canOpenSubmissionLink(`/submissions/${into.combinedId}`, getSubmissions())
  return (
    <div data-member-combined="" className="flex flex-col gap-4">
      <div className={panel}>
        <p className={micro}>{C.memberCombinedTitle}</p>
        <p className="m-0 text-[15px] text-[var(--ks-ink-900)]">
          {C.memberCombinedLine.split("{title}")[0]}
          {canOpen ? <Link href={`/submissions/${into.combinedId}`} className={link}>{into.title}</Link> : <span className="font-semibold">{into.title}</span>}
          {fill(C.memberCombinedLine.split("{title}")[1], { office: shortOffice(into.leadOfficeId) })}
        </p>
        <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">
          {fill(C.memberDecidedBy, { by: into.decidedBy, date: dateOf(into.decidedAt), reason: into.reason })} Your problem, users, data and benefits are in the combined idea, marked {office}.
        </p>
        <p className="m-0 text-[14px] text-[var(--ks-ink-700)]">{fill(canOpen ? C.memberFollow : C.memberFollowNoAccess, { owner: into.ownerName, office: shortOffice(into.leadOfficeId) })}</p>
        <div className="flex flex-wrap gap-4 pt-1">
          {canOpen ? <Link href={`/submissions/${into.combinedId}`} className={link}>{C.openCombined}</Link> : null}
          {asked && <a href={`mailto:${asked}`} className={link}>Ask a question about this decision</a>}
        </div>
      </div>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border border-[var(--ks-limestone-dark)] bg-white p-4 text-[14px]">
        <dt className={micro}>{C.statusWord}</dt><dd className="m-0">{C.statusCombined}</dd>
        <dt className={micro}>{C.reviewWord}</dt><dd className="m-0">{C.reviewClosed}</dd>
        <dt className={micro}>Sent</dt><dd className="m-0">{dateOf(sub.submittedAt)} by {String(fd(sub).submitterName || "")}</dd>
        <dt className={micro}>{C.onBoardWord}</dt><dd className="m-0">{C.onBoardOnly}</dd>
      </dl>
    </div>
  )
}

export function LinkedIdeasPanel({ sub }: { sub: Submission }) {
  const l = fd(sub).linkedIdeas as Fd
  const others = (l.others ?? []) as { id: string; title: string; officeId: string; sentBy: string }[]
  return (
    <div data-linked-ideas="" className={panel}>
      <p className={micro}>{C.linkedTitle}</p>
      <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">{fill(C.linkedLine, { by: l.decidedBy, date: dateOf(l.decidedAt), reason: l.reason })}</p>
      <ul className="m-0 list-none p-0 text-[14px]">
        {others.map((o) => (
          <li key={o.id}>
            <Link href={`/submissions/${o.id}`} className={link}>{o.title}</Link> · {shortOffice(o.officeId)} · {o.sentBy}
          </li>
        ))}
      </ul>
      <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">{others.length === 1 ? C.linkedShownTwo : fill(C.linkedShown, { n: others.length + 1 })}</p>
    </div>
  )
}

export function CombinedIdeaPanels({ sub, onChanged, memberStatus }: { sub: Submission; onChanged: () => void | Promise<void>; memberStatus: (id: string) => string }) {
  const { toast } = useToast()
  const from = fd(sub).combinedFrom as Fd
  const members = (from.members ?? []) as { id: string; title: string; officeId: string; sentBy: string; stood: string; told: boolean }[]
  const lines = (fd(sub).combinedLines ?? {}) as Record<string, { officeId: string; submissionId: string; text: string }[]>
  const drafts = (fd(sub).draftFromLead ?? {}) as Fd
  const history = (fd(sub).history ?? []) as { at: string; text: string }[]
  const session = getSession()
  const me = (session?.email || "").toLowerCase()
  const mayUndo = !!from.decidedByEmail && String(from.decidedByEmail).toLowerCase() === me && canUndoToday(from.decidedAt)
  const owner = String(fd(sub).submitterEmail || "").toLowerCase() === me
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<typeof lines>(lines)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const ok = await patchSubmissionFormData(sub.id, { combinedLines: draft })
    setBusy(false)
    if (!ok) return toast({ variant: "destructive", title: "Couldn't save", description: "Try again." })
    setEditing(false)
    await onChanged()
  }
  const undo = async () => {
    setBusy(true)
    try {
      await sendCombine({ action: "undo", clusterId: String(from.clusterId) })
      toast({ title: "Combine undone" })
      await onChanged()
    } catch (e) {
      toast({ variant: "destructive", title: "Couldn't undo", description: e instanceof Error ? e.message : "Try again." })
    } finally {
      setBusy(false)
    }
  }
  const leadOffice = shortOffice(getBusinessUnit(sub))
  void memberStatus

  return (
    <div data-combined-idea="" className="flex flex-col gap-4">
      <div className={panel}>
        <p className={micro}>{fill(C.combinedFromTitle, { n: members.length })}</p>
        <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">{from.decidedBy}, {dateOf(from.decidedAt)}: &ldquo;{from.reason}&rdquo;</p>
        <table className="w-full border-collapse text-left text-[14px]">
          <thead>
            <tr className={micro}>
              <th className="py-1 pr-3">{C.colIdea}</th><th className="pr-3">{C.colOffice}</th><th className="pr-3">{C.colSentBy}</th><th className="pr-3">{C.colStood}</th><th>{C.colTold}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="border-t border-[var(--ks-limestone-dark)]">
                <td className="py-1 pr-3"><Link href={`/submissions/${m.id}`} className={link}>{m.title}</Link>{m.id === from.leadSubmissionId ? ` ${C.leadMark}` : ""}</td>
                <td className="pr-3">{shortOffice(m.officeId)}</td>
                <td className="pr-3">{m.sentBy}</td>
                <td className="pr-3">{statusLabel(m.stood as never)}</td>
                <td>{m.told ? fill(C.toldYes, { date: dateOf(from.decidedAt) }) : C.toldNo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={panel}>
        <p className="m-0 font-heading text-[17px] font-bold text-[var(--ks-ink-900)]">{C.theCombinedIdea}</p>
        {COMBINE_LINE_FIELDS.map((f) => (
          <div key={f.key}>
            <p className={micro}>{{ problem: C.fieldProblem, users: C.fieldUsers, data: C.fieldData, benefits: C.fieldBenefits }[f.key]}</p>
            {(editing ? draft[f.key] : lines[f.key])?.map((l, i) =>
              editing ? (
                <label key={l.submissionId} className="flex items-start gap-2 text-[14px]">
                  <span className="mt-2 font-semibold">{shortOffice(l.officeId)}</span>
                  <Textarea rows={2} value={l.text} onChange={(e) => setDraft({ ...draft, [f.key]: draft[f.key].map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
                </label>
              ) : (
                <p key={l.submissionId} className="m-0 text-[14px] text-[var(--ks-ink-900)]"><span className="font-semibold">{shortOffice(l.officeId)}</span> {l.text}</p>
              ),
            )}
          </div>
        ))}
        <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">{C.ownerCanEdit}</p>
        {owner && (
          <div className="flex gap-3">
            {editing ? (
              <>
                <Button type="button" disabled={busy} onClick={save}>Save</Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={() => { setDraft(lines); setEditing(false) }}>{C.cancel}</Button>
              </>
            ) : (
              <Button type="button" variant="secondary" onClick={() => { setDraft(lines); setEditing(true) }}>Edit lines</Button>
            )}
          </div>
        )}
      </div>

      {Object.keys(drafts).length > 0 && (
        <div className={panel}>
          <p className={micro}>{C.draftsTitle}</p>
          <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">{fill(C.draftsHelp, { office: leadOffice })}</p>
          <ul className="m-0 list-none p-0 text-[14px]">
            {Object.entries(drafts).map(([k, v]) => (
              <li key={k}>{k}: {typeof v === "object" ? JSON.stringify(v) : String(v)} <span className="text-[12px] font-bold uppercase text-[var(--ks-ink-700)]">{C.draftTag}</span></li>
            ))}
          </ul>
        </div>
      )}

      <div className={panel}>
        <p className="m-0 text-[14px] text-[var(--ks-ink-700)]">{C.oneReview}</p>
        <p className={micro}>{C.historyTitle}</p>
        {history.map((h, i) => (
          <p key={i} className="m-0 text-[14px]">{dateOf(h.at)} · {h.text}</p>
        ))}
        {mayUndo && (
          <div>
            <Button type="button" variant="secondary" disabled={busy} onClick={undo}>{C.undoCombine}</Button>
            <span className="ml-3 text-[13px] text-[var(--ks-ink-700)]">Decision maker, until 11:59 pm today</span>
          </div>
        )}
      </div>
    </div>
  )
}

export const isCockpitMemberOf = (s: Submission) => getStatus(s) === "combined" && !!fd(s).combinedInto
