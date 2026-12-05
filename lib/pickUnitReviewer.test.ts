// FIX-45 (ES2): a new idea goes to the office's own reviewer (no program set),
// not to a program reviewer who happens to have been added first. Dana's idea
// went to Nora Quist (the ACWS program reviewer) instead of Alan Brooks (AT&R).
import { describe, it, expect } from "vitest"
import { pickUnitReviewer } from "./pickUnitReviewer"

const nora = { name: "Nora Quist", email: "nora@x", office: "acws" }
const alan = { name: "Alan Brooks", email: "alan@x", office: null }

describe("FIX-45 which reviewer a new idea goes to", () => {
  it("on ES2, the office-level reviewer comes first, whatever order they were added in", () => {
    expect(pickUnitReviewer([nora, alan], true)).toEqual({ name: "Alan Brooks", email: "alan@x" })
  })
  it("with no office-level reviewer, the first one on file", () => {
    expect(pickUnitReviewer([nora], true)).toEqual({ name: "Nora Quist", email: "nora@x" })
  })
  it("other sites keep today's rule: the first one on file", () => {
    expect(pickUnitReviewer([nora, alan], false)).toEqual({ name: "Nora Quist", email: "nora@x" })
  })
  it("none on file: nobody", () => {
    expect(pickUnitReviewer([], true)).toBeNull()
  })
})
