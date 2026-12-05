// FIX-47 (ES2): the section (Portfolio, My work, Decision Center, Submit) a record
// was opened from, so the record keeps that tab lit and its Back goes there. Kept
// for this browser tab only; if it cannot be read, My work, as before.

const KEY = "ks-last-section"
const SECTIONS = ["/report", "/home", "/decisions", "/submit"] as const
type Section = (typeof SECTIONS)[number]

const sectionOf = (pathname: string): Section | null =>
  SECTIONS.find((s) => pathname === s || pathname.startsWith(`${s}/`)) ?? null

export function rememberSection(pathname: string): void {
  const s = sectionOf(pathname)
  if (!s) return
  try {
    window.sessionStorage.setItem(KEY, s)
  } catch {
    // storage refused: keep the default
  }
}

export function lastSection(): Section {
  try {
    const v = window.sessionStorage.getItem(KEY)
    return (SECTIONS as readonly string[]).includes(v ?? "") ? (v as Section) : "/home"
  } catch {
    return "/home"
  }
}

const RECORD_PAGES = ["/submissions", "/clusters", "/rollup"]

/** The tab a page lights: its own section, or for a record, group or roll-up page the one it was opened from; else none. */
export function sectionForRecord(pathname: string, last: Section): Section | null {
  const own = sectionOf(pathname)
  if (own) return own
  return RECORD_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? last : null
}
