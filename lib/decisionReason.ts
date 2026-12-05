// FIX-17: a reason typed before Approve or Reject is kept as the decision's reason.
import { getComments, type SubmissionComment } from "@/lib/reviewWorkflow"
import type { Submission } from "@/lib/submissions"

/**
 * A reviewer comment counts as the reason if it was written up to this long
 * before the decision time. The browser clock and the server clock can differ
 * by a few seconds, and the reason is saved just before the status.
 */
export const REASON_WINDOW_MS = 2 * 60 * 1000

export const NO_REASON_TEXT = "No reason was recorded."

/**
 * The reviewer's own words for why a decided record landed where it did: the
 * most recent reviewer/admin comment written at or after (decision time minus
 * REASON_WINDOW_MS). Comments from before the review started are ignored.
 */
export function decisionReasonComment(sub: Submission, decidedAt: string | undefined): SubmissionComment | undefined {
  const floor = decidedAt ? new Date(decidedAt).getTime() - REASON_WINDOW_MS : undefined
  const reviewerComments = getComments(sub).filter((c) => {
    if (c.authorRole !== "reviewer" && c.authorRole !== "admin") return false
    if (floor === undefined || Number.isNaN(floor)) return true
    return new Date(c.createdAt).getTime() >= floor
  })
  return reviewerComments[reviewerComments.length - 1]
}

export function decisionReasonText(sub: Submission, decidedAt: string | undefined): string {
  return decisionReasonComment(sub, decidedAt)?.body || NO_REASON_TEXT
}

/**
 * Keep the typed feedback as the decision's reason: save it as a comment (the
 * same shape postComment writes, with no status change) before the status is
 * set. An empty box saves nothing. Returns true if a comment was saved.
 */
export async function saveDecisionReason(
  text: string,
  save: (comment: SubmissionComment) => Promise<unknown>,
  author: { name: string; role: "reviewer" | "admin" },
  newId: () => string,
  now: () => string = () => new Date().toISOString(),
): Promise<boolean> {
  const body = text.trim()
  if (!body) return false
  await save({ id: newId(), authorName: author.name, authorRole: author.role, body, createdAt: now() })
  return true
}
