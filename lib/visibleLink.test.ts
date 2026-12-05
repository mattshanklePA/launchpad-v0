// FIX-44 (ES2): a link to an idea is offered only to someone who can open it.
// Alan's update after a combine pointed at the combined idea, which belongs to
// BTS now; he got a bare "Submission not found". He gets his own closed idea instead.
import { describe, it, expect } from "vitest"
import { canOpenSubmissionLink, updateLinkFor } from "./visibleLink"

const visible = [{ id: "es2-digitalmarket-vendor-past-performance" }, { id: "es2-atis-promotion-screening" }]

describe("FIX-44 links only to ideas the viewer can open", () => {
  it("a link to an idea the viewer can see is kept; one they cannot is not", () => {
    expect(canOpenSubmissionLink("/submissions/es2-atis-promotion-screening", visible)).toBe(true)
    expect(canOpenSubmissionLink("/submissions/combined-831fcea7", visible)).toBe(false)
  })
  it("a link that is not to an idea is always kept", () => {
    expect(canOpenSubmissionLink("/decisions", visible)).toBe(true)
  })
  it("an update whose idea the viewer cannot open points at their own closed idea", () => {
    const u = { link: "/submissions/combined-831fcea7", linkLabel: "See the combined idea", submissionId: "es2-digitalmarket-vendor-past-performance" }
    expect(updateLinkFor(u, visible)).toEqual({ link: "/submissions/es2-digitalmarket-vendor-past-performance", linkLabel: "Open the idea you were reviewing" })
  })
  it("an update the viewer can follow is unchanged; with nothing they can open, no link", () => {
    const ok = { link: "/submissions/es2-atis-promotion-screening", linkLabel: "Open the idea", submissionId: "x" }
    expect(updateLinkFor(ok, visible)).toEqual({ link: ok.link, linkLabel: ok.linkLabel })
    expect(updateLinkFor({ link: "/submissions/combined-1", linkLabel: "See", submissionId: "gone" }, visible)).toEqual({ link: "", linkLabel: "" })
  })
})
