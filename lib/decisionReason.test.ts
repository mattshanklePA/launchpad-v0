// FIX-17: a reason typed before Approve or Reject is kept as the decision's reason.
import { describe, it, expect } from "vitest"
import { decisionReasonText, saveDecisionReason, NO_REASON_TEXT, REASON_WINDOW_MS } from "@/lib/decisionReason"
import { tenantCopy } from "@/lib/tenant/copy"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import type { Submission } from "@/lib/submissions"
import type { SubmissionComment } from "@/lib/reviewWorkflow"

type Status = "approved" | "rejected"
const DECIDED_AT = "2026-12-03T16:00:00.000Z"

/** A tiny in-memory record that mirrors what Approve/Reject does: save the reason, then set the status. */
async function decide(box: string, status: Status, role: "reviewer" | "admin" = "reviewer") {
  const comments: SubmissionComment[] = []
  const sub = { id: "s1", submittedAt: "2026-12-01T10:00:00.000Z", status: "submitted", formData: { comments } } as unknown as Submission
  await saveDecisionReason(box, async (c) => { comments.push(c) }, { name: "Rae", role }, () => "c1", () => "2026-12-03T15:59:58.000Z")
  sub.status = status as never
  return { sub, comments }
}

describe("FIX-17 reason typed before the decision", () => {
  it.each(["approved", "rejected"] as const)("%s with text saves one reviewer comment and the record reads it", async (status) => {
    const { sub, comments } = await decide("  Meets the bar.  ", status)
    expect(comments).toHaveLength(1)
    expect(comments[0]).toMatchObject({ body: "Meets the bar.", authorRole: "reviewer" })
    expect(sub.status).toBe(status)
    expect(decisionReasonText(sub, DECIDED_AT)).toBe("Meets the bar.")
  })

  it("keeps the admin role when an admin decides", async () => {
    const { comments } = await decide("ok", "approved", "admin")
    expect(comments[0].authorRole).toBe("admin")
  })

  it("approve with an empty box saves no comment and reads 'No reason was recorded.'", async () => {
    for (const box of ["", "   "]) {
      const { sub, comments } = await decide(box, "approved")
      expect(comments).toHaveLength(0)
      expect(decisionReasonText(sub, DECIDED_AT)).toBe(NO_REASON_TEXT)
      expect(NO_REASON_TEXT).toBe("No reason was recorded.")
    }
  })
})

describe("FIX-17 reason lookup window", () => {
  const at = (ms: number) => new Date(Date.parse(DECIDED_AT) + ms).toISOString()
  const withComment = (createdAt: string, authorRole = "reviewer") =>
    ({ id: "x", submittedAt: "2026-12-01T10:00:00.000Z", status: "approved", formData: { comments: [{ id: "c", authorName: "R", authorRole, body: "why", createdAt }] } }) as unknown as Submission

  it("finds a comment written up to two minutes before the decision time", () => {
    expect(REASON_WINDOW_MS).toBe(120000)
    expect(decisionReasonText(withComment(at(-REASON_WINDOW_MS)), DECIDED_AT)).toBe("why")
    expect(decisionReasonText(withComment(at(-5000)), DECIDED_AT)).toBe("why")
    expect(decisionReasonText(withComment(at(3000)), DECIDED_AT)).toBe("why")
  })

  it("ignores a comment written before the review started", () => {
    expect(decisionReasonText(withComment(at(-REASON_WINDOW_MS - 1000)), DECIDED_AT)).toBe(NO_REASON_TEXT)
  })

  it("ignores submitter comments", () => {
    expect(decisionReasonText(withComment(at(0), "submitter"), DECIDED_AT)).toBe(NO_REASON_TEXT)
  })
})

describe("FIX-17 rvReasonHint wording", () => {
  it("shows the line on ES2 only", () => {
    expect(tenantCopy(es2).rvReasonHint).toBe("If you approve or reject, this is kept as the reason.")
    for (const t of [uspto, doc, dow]) expect(tenantCopy(t).rvReasonHint).toBe("")
  })
})
