// FIX-43 (ES2): after "Combine into one idea" the leader lands on the combined idea,
// so the demo can go straight to it; after "Keep separate" the list of groups is next.
import { describe, it, expect } from "vitest"
import { afterOverlapDecisionPath } from "./afterOverlapDecision"

describe("FIX-43 where a leader lands after an overlap decision", () => {
  it("a combine opens the combined idea", () => {
    expect(afterOverlapDecisionPath("combined-831fcea7")).toBe("/submissions/combined-831fcea7")
  })
  it("keep separate (no combined idea) goes back to the list of groups", () => {
    expect(afterOverlapDecisionPath(undefined)).toBe("/clusters")
    expect(afterOverlapDecisionPath("")).toBe("/clusters")
  })
})
