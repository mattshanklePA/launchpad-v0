// FIX-43 (ES2): where a leader lands after deciding an overlap group. A combine
// opens the combined idea it made; keep separate goes back to the list of groups (FIX-27).
export function afterOverlapDecisionPath(combinedId: string | undefined): string {
  return combinedId ? `/submissions/${combinedId}` : "/clusters"
}
