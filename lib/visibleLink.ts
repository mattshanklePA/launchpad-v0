// FIX-44 (ES2): offer a link to an idea only to someone who can open it. The
// browser's list of ideas is already cut to what the signed-in person may see
// (the server decides that), so an idea missing from it is one they cannot open.

type Visible = { id: string }[]

const ideaId = (href: string): string | null => {
  const m = /^\/submissions\/([^/?#]+)$/.exec(href)
  return m ? decodeURIComponent(m[1]) : null
}

export function canOpenSubmissionLink(href: string, visible: Visible): boolean {
  const id = ideaId(href)
  return id === null || visible.some((s) => s.id === id)
}

/** An update's link, or the person's own idea when they cannot open the one it names, or none. */
export function updateLinkFor(
  u: { link: string; linkLabel: string; submissionId?: string },
  visible: Visible,
): { link: string; linkLabel: string } {
  if (!u.link || canOpenSubmissionLink(u.link, visible)) return { link: u.link, linkLabel: u.linkLabel }
  const own = u.submissionId ? `/submissions/${u.submissionId}` : ""
  if (own && own !== u.link && canOpenSubmissionLink(own, visible)) return { link: own, linkLabel: "Open the idea you were reviewing" }
  return { link: "", linkLabel: "" }
}
