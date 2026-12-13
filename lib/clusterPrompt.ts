// The text the overlap-group advice reads about one idea. Pure (no I/O) so it
// can be tested on the built input; app/cluster-actions.ts is "use server".

import { tenantCopy } from "@/lib/tenant/copy"
import type { Submission } from "@/lib/submissions"
import { businessUnitLabel } from "@/lib/reviewWorkflow"
import { impactedUsersLabel } from "@/lib/impactedUsersLabel"

function fmt(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v.length > 0 ? v.join(", ") : "(not provided)"
  return v && v.trim() !== "" ? v : "(not provided)"
}

export function clusterMemberSummary(s: Submission, idx: number): string {
  const d = s.formData
  return `
=== USE CASE ${idx + 1}: ${d.useCaseTitle || "Untitled"} (id: ${s.id}) ===
${tenantCopy().overlapOfficeLabel}: ${fmt(d.submitterOffice ? businessUnitLabel(d.submitterOffice) : undefined)}
Problem: ${fmt(d.problemDefinition || d.coreProblem)}
Solution: ${fmt(d.solutionSummary || d.proposedSolution)}
Target audience: ${fmt(d.targetAudience)}
Users impacted: ${fmt(impactedUsersLabel(d.impactedUsersCount))}
Value to users: ${fmt(d.userValue)}
Value to the business: ${fmt(d.businessValue)}
`
}

/**
 * FIX-28 (ES2): where the site says "idea" (features.cockpitLook), Plumb's overlap read asks for
 * "idea" and never "use case". Shared with other sites only through this one gate: they get nothing.
 */
export const ES2_IDEA_WORDING_LINE =
  'Call each one an "idea". Never write "use case" or "use cases": say "idea" or "ideas".'

export function ideaWordingForTenant(tenant: { features?: Record<string, boolean | undefined> }): string {
  return tenant.features?.cockpitLook ? `\n\n${ES2_IDEA_WORDING_LINE}` : ""
}

/** The same rule applied to what comes back, so one stray phrase cannot reach the screen. */
export function applyIdeaWording(text: string, tenant: { features?: Record<string, boolean | undefined> }): string {
  if (!tenant.features?.cockpitLook) return text
  return text.replace(/\buse cases\b/gi, (m) => (m[0] === "U" ? "Ideas" : "ideas")).replace(/\buse case\b/gi, (m) => (m[0] === "U" ? "Idea" : "idea"))
}
