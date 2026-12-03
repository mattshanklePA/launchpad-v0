import { getTenant, type TenantConfig } from "@/lib/tenant"
import { tenantCopy } from "@/lib/tenant/copy"

// Plumb's one-sentence line at the bottom of the Command Center right rail
// (RD-1, mock 01/02's "Where the portfolio stands" rail). Deterministic —
// no model call, no chat behind it. Exactly three fixed strings, chosen by
// rule from the same counts the rail's own KPI cards and hero already show,
// so Plumb's sentence can never say something the numbers above it don't.

/**
 * `hasCriticalItem`: whether an action item with severity "critical" exists
 * in the current scope's own action list — NOT whether the enterprise-only
 * hero card is rendering (that's a separate, department-scope-only display
 * decision; a bureau/office scope can have a real critical item with no hero
 * card at all). `warningCount` should be the same "wants a reviewer" count
 * the scope's own "no reviewer assigned" action row already computed, not a
 * sum across every warning-severity item (issue #218).
 */
export function plumbLine(
  hasCriticalItem: boolean,
  warningCount: number,
  tenant: TenantConfig = getTenant(),
  /** FIX-22: a card on the page is at attention or worse. Read only where the tenant has a footer line for it (ES2). */
  attentionOnPage: boolean = false,
): string {
  const copy = tenantCopy(tenant)
  // FIX-23 (ES2): the page marks something Attention, so the footer points to it before any other line.
  if (attentionOnPage && copy.plumbSeeAttention) return copy.plumbSeeAttention
  if (hasCriticalItem) {
    return "The cluster is the only thing blocking approvals this week. Everything else can wait until it is settled."
  }
  if (warningCount > 0) {
    return `Nothing is blocked. ${warningCount} item${warningCount === 1 ? "" : "s"} want${warningCount === 1 ? "s" : ""} a reviewer when you have time.`
  }
  return `${copy.nothingNeedsAttention}. ${copy.plumbInsideGates}`
}

/**
 * FIX-23: whether anything the page shows is at Attention or worse: a card, an action item, or a list row.
 * The footer reads this, so it can never say all is well beside an Attention mark.
 */
export function pageHasAttention(page: {
  cards?: ReadonlyArray<{ status?: string }>
  items?: ReadonlyArray<{ severity?: string }>
  rows?: ReadonlyArray<{ statusKeystone?: string }>
}): boolean {
  return (
    (page.cards ?? []).some((c) => c.status === "warning" || c.status === "critical") ||
    (page.items ?? []).some((i) => i.severity === "warning" || i.severity === "critical") ||
    (page.rows ?? []).some((r) => r.statusKeystone === "attention" || r.statusKeystone === "alert")
  )
}
