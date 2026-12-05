// FIX-47 (ES2): a record opened from Portfolio keeps Portfolio lit, and its Back
// goes to Portfolio; the same for the Decision Center and My work.
import { describe, it, expect, beforeEach } from "vitest"
import { rememberSection, lastSection, sectionForRecord } from "./lastSection"

describe("FIX-47 where a record was opened from", () => {
  beforeEach(() => window.sessionStorage.clear())
  it("remembers the last section page visited, and only section pages", () => {
    rememberSection("/report")
    expect(lastSection()).toBe("/report")
    rememberSection("/submissions/abc")
    expect(lastSection()).toBe("/report")
    rememberSection("/decisions")
    expect(lastSection()).toBe("/decisions")
  })
  it("defaults to My work when nothing is remembered", () => {
    expect(lastSection()).toBe("/home")
  })
  it("a record or a group lights the section it was opened from", () => {
    expect(sectionForRecord("/submissions/abc", "/report")).toBe("/report")
    expect(sectionForRecord("/clusters/x", "/decisions")).toBe("/decisions")
    expect(sectionForRecord("/report", "/decisions")).toBe("/report")
    expect(sectionForRecord("/admin", "/report")).toBeNull()
  })
})
