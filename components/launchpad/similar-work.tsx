"use client"

// F9-2b (#372): "Something similar may already exist" in guided intake. ES2 only,
// behind `features.alreadyHave` (a missing setting means off).
//   - `useSimilarWork` reads the F9-2a action: once when the draft first has a
//     title and a description, then only after typing has stopped for a moment
//     and the text really changed. A failed read never blocks typing or sending.
//   - `SimilarWorkPanel` shows the matches and the three choices. It sends
//     nothing itself; the parent gets the choice, the text and the ids only.

import { useEffect, useRef, useState } from "react"
import { SectionTitle } from "@/components/cockpit"
import { Input } from "@/components/ui/input"
import { checkAlreadyHave } from "@/app/already-have-actions"
import { hasEnoughWords } from "@/lib/reviewerDecision"
import { MAX_DRAFT_TEXT, type AlreadyHaveView, type ReuseChoice } from "@/lib/reuseCheck"
import type { TenantConfig } from "@/lib/tenant/types"
import type { tenantCopy } from "@/lib/tenant/copy"

/** How long typing must stop before the check runs again. */
export const SIMILAR_WORK_PAUSE_MS = 1000

export type SimilarWorkState =
  | { status: "idle" }
  | { status: "ok"; matches: AlreadyHaveView[] }
  | { status: "error" }

/** What the screen sends: the choice, the text and the ids. Nothing else. */
export type SentReuseCheck = { choice: ReuseChoice; ids: string[]; differenceText?: string }
export type ReuseChange = { sent: SentReuseCheck | null; blocking: boolean }

export function draftTextFor(title: unknown, description: unknown): string | null {
  const t = typeof title === "string" ? title.trim() : ""
  const d = typeof description === "string" ? description.trim() : ""
  if (!t || !d) return null
  return `${t}\n${d}`.slice(0, MAX_DRAFT_TEXT)
}

export function useSimilarWork(enabled: boolean, title: unknown, description: unknown): SimilarWorkState {
  const [state, setState] = useState<SimilarWorkState>({ status: "idle" })
  const checked = useRef<string | null>(null) // text last sent to the check
  const request = useRef(0)
  const text = enabled ? draftTextFor(title, description) : null

  useEffect(() => {
    if (!text || text === checked.current) return
    const run = () => {
      checked.current = text
      const mine = ++request.current
      checkAlreadyHave(text).then(
        (matches) => { if (mine === request.current) setState({ status: "ok", matches }) },
        () => { if (mine === request.current) setState({ status: "error" }) },
      )
    }
    // The first check runs at once; after that, only when typing has stopped.
    if (checked.current === null) { run(); return }
    const timer = setTimeout(run, SIMILAR_WORK_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => () => { request.current++ }, [])
  return state
}

export function reuseIsDone(choice: ReuseChoice | null, text: string): boolean {
  if (!choice) return false
  return choice !== "mine_different" || hasEnoughWords(text)
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
}

const NAME = "reuse-choice"

export function SimilarWorkPanel({
  state,
  copy,
  tenant,
  choice,
  text,
  onChoice,
  onText,
}: {
  state: SimilarWorkState
  copy: ReturnType<typeof tenantCopy>
  tenant: TenantConfig
  choice: ReuseChoice | null
  text: string
  onChoice: (c: ReuseChoice) => void
  onText: (t: string) => void
}) {
  if (state.status === "idle") return null
  const choices: Array<[ReuseChoice, string]> = [
    ["use_that", copy.alreadyHaveUseThat],
    ["mine_different", copy.alreadyHaveDifferent],
    ["not_sure", copy.alreadyHaveNotSure],
  ]
  return (
    <section
      className="min-w-0 rounded-lg border border-[var(--ks-line,#D6CEBE)] bg-white p-5"
      aria-label={copy.alreadyHaveTitle}
      data-testid="similar-work"
    >
      <SectionTitle title={copy.alreadyHaveTitle} />
      <p className="mt-2 text-xs text-[var(--ks-ink-700,#4A545E)]">{copy.alreadyHaveSample}</p>
      {state.status === "error" ? (
        <p className="mt-3 text-sm" role="status">{copy.alreadyHaveCouldNot}</p>
      ) : state.matches.length === 0 ? (
        <p className="mt-3 text-sm" role="status">{copy.alreadyHaveNone}</p>
      ) : (
        <>
          <ul className="m-0 mt-3 list-none p-0">
            {state.matches.map((m) => {
              const tool = tenant.toolsInUse?.find((t) => t.id === m.id)
              return (
                <li key={m.id} className="min-w-0 border-b border-[#E7E1D6] py-2.5 text-sm">
                  {m.inMyScope && !tool ? (
                    <a className="break-words font-semibold text-[#006BA1] underline underline-offset-2 hover:text-[#1E252C]" href={`/submissions/${m.id}`}>
                      {m.title}
                    </a>
                  ) : (
                    <span className="break-words font-semibold text-[var(--ks-ink-900,#1E252C)]">{m.title}</span>
                  )}
                  <p className="m-0 mt-0.5 break-words text-xs text-[var(--ks-ink-700,#4A545E)]">
                    {fill(copy.alreadyHaveOwnedBy, { office: m.officeLabel })}. {m.statusLine}
                  </p>
                  {tool ? (
                    <p className="m-0 mt-0.5 break-words text-sm text-[var(--ks-ink-800,#2A333C)]">
                      {fill(copy.alreadyHaveWhatItDoes, { sentence: tool.whatItDoes })}
                    </p>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <fieldset className="m-0 mt-4 min-w-0 border-0 p-0">
            <legend className="mb-2 p-0 text-sm font-bold text-[var(--ks-ink-900,#1E252C)]">{copy.alreadyHaveQuestion}</legend>
            {choices.map(([value, label]) => (
              <label key={value} className="flex items-start gap-2 py-1 text-sm">
                <input type="radio" name={NAME} value={value} checked={choice === value} onChange={() => onChoice(value)} className="mt-1" />
                <span>{label}</span>
              </label>
            ))}
            {choice === "mine_different" ? (
              <div className="mt-2 pl-6">
                <label htmlFor="reuse-different" className="mb-1 block text-xs font-bold text-[var(--ks-ink-700,#4A545E)]">
                  {copy.alreadyHaveHow}
                </label>
                <Input id="reuse-different" data-testid="reuse-different" value={text} onChange={(e) => onText(e.target.value)} required />
              </div>
            ) : null}
          </fieldset>
        </>
      )}
    </section>
  )
}
