// F9-3 (#373): "Similar work found at intake", read-only. ES2 only
// (`features.alreadyHave`); every other tenant gets nothing. Shows the titles
// that were shown to the submitter, what the submitter chose and, when there is
// one, the "how is it different" text. A record with no `reuseCheck` (form mode,
// or sent before F9) says "No similar work was flagged at intake". Plain label and value style,
// like the review mocks. No inputs, no buttons.

import type { ReuseCheck } from "@/lib/reuseCheck"
import type { TenantConfig } from "@/lib/tenant/types"
import { tenantCopy } from "@/lib/tenant/copy"
import { combineCopy, fill } from "@/lib/combineCopy"
import { formatKeystoneDate } from "@/components/dashboard/command-center-data"

export function readReuseCheck(formData: unknown): ReuseCheck | null {
  const rc = (formData as { reuseCheck?: unknown } | null)?.reuseCheck
  if (!rc || typeof rc !== "object") return null
  const r = rc as Partial<ReuseCheck>
  if (r.choice !== "use_that" && r.choice !== "mine_different" && r.choice !== "not_sure") return null
  return { choice: r.choice, matches: Array.isArray(r.matches) ? r.matches : [], differenceText: r.differenceText, at: r.at ?? "" }
}

export function SimilarWorkAtIntake({ formData, tenant }: { formData: unknown; tenant: TenantConfig }) {
  if (!tenant.features.alreadyHave) return null
  const copy = tenantCopy(tenant)
  const rc = readReuseCheck(formData)
  const choiceLabel = rc
    ? { use_that: copy.alreadyHaveChoseUseThat, mine_different: copy.alreadyHaveChoseDifferent, not_sure: copy.alreadyHaveChoseNotSure }[rc.choice]
    : ""
  // An idea kept separate in an overlap group was flagged, whatever the intake check said.
  const linked = (formData as { linkedIdeas?: { decidedAt?: string; others?: unknown[] } } | null)?.linkedIdeas
  const flagged =
    !rc && linked && Array.isArray(linked.others) && linked.others.length > 0
      ? fill(combineCopy.linkedFlagged, {
          others: linked.others.length,
          ideas: linked.others.length === 1 ? "idea" : "ideas",
          date: linked.decidedAt ? formatKeystoneDate(linked.decidedAt) : "",
        })
      : ""
  const titles = rc ? rc.matches.map((m) => m.title).filter(Boolean) : []
  return (
    <section aria-label={copy.alreadyHaveSectionTitle} data-review="similar-work-at-intake" className="flex min-w-0 flex-col gap-1.5">
      <div className="text-sm font-medium">{copy.alreadyHaveSectionTitle}</div>
      {rc ? (
        <>
          {titles.length > 0 ? (
            <ul className="m-0 list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
              {titles.map((t, i) => <li key={i} className="break-words">{t}</li>)}
            </ul>
          ) : null}
          <p className="m-0 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{copy.alreadyHaveChose}</span> {choiceLabel}
          </p>
          {rc.differenceText ? (
            <div>
              <div className="text-[13px] font-medium">{copy.alreadyHaveHow}</div>
              <p className="m-0 whitespace-pre-wrap text-sm text-muted-foreground">{rc.differenceText}</p>
            </div>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-sm text-muted-foreground">{flagged || copy.alreadyHaveNotChecked}</p>
      )}
    </section>
  )
}
