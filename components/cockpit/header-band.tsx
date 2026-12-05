// K1 HeaderBand (docs/design/cockpit/Main.dc.html, "Page kit"). Presentation
// only: every word and slot comes in as a prop. Keystone mark only, never an
// agency seal. Band color is basalt-800 unless the caller passes the tenant's
// `theme.primary`.

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { KeystoneMark } from "./keystone-mark"

export function HeaderBand({
  eyebrow,
  title,
  subtitle,
  actions,
  account,
  nav,
  background,
  className,
  headingLevel = "h1",
}: {
  eyebrow: string
  title: string
  subtitle?: string
  actions?: ReactNode
  /** FIX-40: the signed-in person. Pinned top right; never wraps onto its own line. */
  account?: ReactNode
  nav?: ReactNode
  /** Tenant `theme.primary`; defaults to --ks-basalt-800. */
  background?: string
  className?: string
  /** Use "h2" where the page already has an h1 (the shell band). */
  headingLevel?: "h1" | "h2"
}) {
  const Heading = headingLevel
  return (
    <header
      data-cockpit="header-band"
      className={cn("border-b-[3px] border-[var(--ks-amber)] px-8 py-3.5 text-[var(--ks-chalk)]", className)}
      style={{ background: background ?? "var(--ks-basalt-800)" }}
    >
      {/* FIX-40: title and account hold the first row; the actions take the space
          between and wrap inside it as the window narrows. Below md they drop to a
          full-width row of their own, under the title, with the account still top right. */}
      <div data-cockpit="band-row" className="flex flex-wrap items-center gap-x-4 gap-y-3 md:flex-nowrap">
        <KeystoneMark />
        <div className="flex min-w-[12rem] max-w-[60rem] shrink flex-col gap-0.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--ks-amber-light)]">
            {eyebrow}
          </span>
          <Heading className="ks-page-title text-[var(--ks-chalk)]" style={{ fontSize: 22 }}>
            {title}
          </Heading>
          {subtitle ? <p className="m-0 text-[13px] text-[var(--ks-chalk)]">{subtitle}</p> : null}
        </div>
        {actions ? (
          <div
            data-cockpit="band-actions"
            className="order-last flex w-full min-w-0 flex-wrap items-center gap-3 md:order-none md:w-auto md:flex-1 md:justify-end"
          >
            {actions}
          </div>
        ) : null}
        {account ? (
          <div data-cockpit="band-account" className="ml-auto shrink-0">
            {account}
          </div>
        ) : null}
      </div>
      {nav ? <div className="mt-3">{nav}</div> : null}
    </header>
  )
}
