"use client"

// FIX-28 (ES2): the "Updates" block at the top of My work, above "Do this first"
// (Updates.dc.html). One card per update, with the reason, a link and a "new"
// count. An update clears when it is opened. Stored on the server, so it
// survives a reload and a sign-out. Shows nothing when there is nothing.

import { useEffect, useState } from "react"
import Link from "next/link"
import { SectionTitle } from "@/components/cockpit"
import { combineCopy as C, fill } from "@/lib/combineCopy"
import { fetchUpdates, markUpdateRead } from "@/lib/combineClient"
import type { AppUpdate } from "@/lib/updates"
import { getSubmissions } from "@/lib/submissions"
import { updateLinkFor } from "@/lib/visibleLink"

export function UpdatesBlock() {
  const [updates, setUpdates] = useState<AppUpdate[]>([])

  useEffect(() => {
    let live = true
    fetchUpdates().then((u) => live && setUpdates(u))
    return () => {
      live = false
    }
  }, [])

  const open = (u: AppUpdate) => {
    setUpdates((prev) => prev.map((x) => (x.id === u.id ? { ...x, readAt: new Date().toISOString() } : x)))
    void markUpdateRead(u.id)
  }

  const unread = updates.filter((u) => !u.readAt)
  // An opened update clears: only the new ones stay in the block.
  if (unread.length === 0) return null

  // FIX-44: a link is offered only to an idea this person can open.
  const visible = getSubmissions()
  return (
    <section aria-label={C.updatesTitle} data-updates="" className="flex flex-col gap-3">
      <SectionTitle title={C.updatesTitle} context={fill(C.updatesNew, { n: unread.length })} />
      {unread.map((u) => {
        const { link, linkLabel } = updateLinkFor(u, visible)
        return (
        <article key={u.id} className="flex flex-col gap-1 border border-[var(--ks-limestone-dark)] bg-white p-4">
          <p className="m-0 font-heading text-[15px] font-bold text-[var(--ks-ink-900)]">{u.title}</p>
          <p className="m-0 text-[14px] text-[var(--ks-ink-900)]">{u.body}</p>
          <p className="m-0 text-[13px] text-[var(--ks-ink-700)]">{u.why}</p>
          {link && (
            <Link href={link} onClick={() => open(u)} className="text-sm font-semibold text-[var(--ks-active-blue-dark)] underline-offset-2 hover:underline">
              {linkLabel}
            </Link>
          )}
        </article>
        )
      })}
    </section>
  )
}
