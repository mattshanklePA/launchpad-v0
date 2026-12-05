// FIX-39 (ES2): what the submitter wrote about how she will know it works. A written
// outcome metric wins; where none is written, ES2 (`features.cockpitLook`) shows the answer
// to "What is the expected business impact?" instead of "not set". The other sites keep
// today's reading. Pure, no I/O.

import type { TenantConfig } from "@/lib/tenant/types"

type Fields = Record<string, unknown>
const text = (fd: Fields, k: string): string => (typeof fd[k] === "string" ? (fd[k] as string).trim() : "")

export function outcomeMeasureText(formData: unknown, tenant: TenantConfig): string {
  const fd = (formData && typeof formData === "object" ? formData : {}) as Fields
  const written = text(fd, "metricsSummary") || text(fd, "successMetrics")
  if (written || !tenant.features.cockpitLook) return written
  return text(fd, "businessValueSummary") || text(fd, "businessValue")
}
