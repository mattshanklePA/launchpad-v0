// FIX-45 (ES2): the reviewer a new idea is routed to. `rows` are the office's
// reviewers in the order they were added. With `preferOfficeLevel` (ES2), a
// reviewer with no program set (the office's own reviewer) comes first; other
// sites keep the first one on file, as before.
type Row = { name: string; email: string; office?: string | null }

export function pickUnitReviewer(rows: Row[], preferOfficeLevel: boolean): { name: string; email: string } | null {
  const pick = (preferOfficeLevel ? rows.find((r) => !r.office) : undefined) ?? rows[0]
  return pick ? { name: pick.name, email: pick.email } : null
}
