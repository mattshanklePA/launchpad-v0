// The text the overlap-group advice reads about one idea. Pure (no I/O) so it
// can be tested on the built input; app/cluster-actions.ts is "use server".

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
Program office: ${fmt(d.submitterOffice ? businessUnitLabel(d.submitterOffice) : undefined)}
Problem: ${fmt(d.problemDefinition || d.coreProblem)}
Solution: ${fmt(d.solutionSummary || d.proposedSolution)}
Target audience: ${fmt(d.targetAudience)}
Users impacted: ${fmt(impactedUsersLabel(d.impactedUsersCount))}
Value to users: ${fmt(d.userValue)}
Value to the business: ${fmt(d.businessValue)}
`
}
