"use client"

// FIX-25 (ES2): the Overlap panel's "See the N groups" control and its popover.
// Opens on hover, keyboard focus or click; closes on Escape, a click outside, when
// focus leaves, and a short while after the pointer leaves control and popover.

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { officeShortCode, type PortfolioReport } from "@/lib/portfolioReport"

type Group = PortfolioReport["summary"]["overlap"]["list"][number]

export type OverlapGroupsCopy = {
  seeGroups: string
  seeGroupsOne: string
  groupIdeas: string
  popoverLabel: string
  decide: string
  decided: string
}

const CLOSE_DELAY_MS = 250
const fillN = (t: string, n: number) => t.replace("{n}", String(n))
const LINK =
  "font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ks-active-blue)]"

export function OverlapGroups({ groups, copy }: { groups: Group[]; copy: OverlapGroupsCopy }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const id = useId()

  const cancel = () => clearTimeout(timer.current)
  const show = () => {
    cancel()
    setOpen(true)
  }
  const later = () => {
    cancel()
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    const onOutside = (e: Event) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onOutside)
    document.addEventListener("touchstart", onOutside)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onOutside)
      document.removeEventListener("touchstart", onOutside)
    }
  }, [open])

  useEffect(() => cancel, [])

  return (
    <div
      ref={wrap}
      className="w-fit"
      onMouseEnter={show}
      onMouseLeave={later}
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onFocus={show}
        onClick={show}
        className={`text-sm ${LINK}`}
      >
        {groups.length === 1 ? copy.seeGroupsOne : fillN(copy.seeGroups, groups.length)}
      </button>
      {open ? (
        <div
          id={id}
          role="group"
          aria-label={copy.popoverLabel}
          className="absolute inset-x-0 top-full z-30 mt-1 rounded-lg border border-[var(--ks-limestone-dark)] bg-white p-4 shadow-md"
        >
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {groups.map((g) => (
              <li key={g.id} className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-[var(--ks-ink-700)]">
                <span data-group-name className="font-semibold text-[var(--ks-ink-900)]">{g.title}</span>
                <span>{fillN(copy.groupIdeas, g.ideas)}</span>
                <span className="font-mono text-xs">{g.offices.map(officeShortCode).join(", ")}</span>
                <Link href={g.href} className={LINK}>
                  {g.waiting ? copy.decide : copy.decided}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
