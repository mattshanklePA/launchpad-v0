"use client"

// MOCK-4 (ES2): "Why these look like the same effort". Three plain lines (same
// problem, same users, same data), each quoting a short phrase from the ideas'
// own text. No percentage and no list of shared words; the score stays in the
// full-text view only (it is not shown on this screen).

import { SectionTitle } from "@/components/cockpit"
import { spellCount } from "@/components/dashboard/command-center-data"
import type { Submission } from "@/lib/submissions"
import { getTenant } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"
import type { TenantConfig } from "@/lib/tenant/types"
import { overlapReasons } from "@/lib/overlapReasons"

export function ClusterReasons({ members, tenant = getTenant() }: { members: Submission[]; tenant?: TenantConfig }) {
  const copy = tenantCopy(tenant)
  const labels = { problem: copy.overlapReasonProblem, users: copy.overlapReasonUsers, data: copy.overlapReasonData }
  const reasons = overlapReasons(members, tenant)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <SectionTitle title={copy.overlapReasonsTitle} />
      <div className="border border-[var(--ks-limestone-dark)] bg-white px-5 py-2">
        {reasons.map((r) => (
          <div key={r.key} data-overlap-reason={r.key} className="border-t border-[var(--ks-limestone)] py-2.5 first:border-t-0">
            <p className="m-0 font-semibold text-[var(--ks-ink-900)]">{labels[r.key]}</p>
            <p className="m-0 mt-[3px] text-xs text-[var(--ks-ink-700)]">
              {r.quotes.length === 0
                ? copy.overlapReasonNone
                : r.same
                  ? members.length === 2
                    ? copy.overlapReasonBoth.replace("{text}", r.quotes[0].text)
                    : copy.overlapReasonAll.replace("{text}", r.quotes[0].text).replace("{count}", spellCount(members.length).toLowerCase())
                  : r.quotes.map((q) => `${q.office}: "${q.text}"`).join(" · ")}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
