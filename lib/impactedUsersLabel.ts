// One readable label for the stored `impactedUsersCount` code, shared by the
// AI inputs and the PDF so they agree. An unknown value is returned unchanged.

const LABELS: Record<string, string> = {
  lt_10: "Fewer than 10 users",
  "10_50": "10–50 users",
  "50_500": "50–500 users",
  gt_500: "More than 500 users",
}

export function impactedUsersLabel(code: string | undefined | null): string {
  if (!code) return ""
  return Object.prototype.hasOwnProperty.call(LABELS, code) ? LABELS[code] : code
}
