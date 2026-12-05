// FIX-49 (ES2): "Could they share one solution?" fits the group page's column
// (no sideways scroll for three offices) and its row labels sit level with the values.
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"

const src = readFileSync("components/clusters/cluster-profiles.tsx", "utf8")

describe("FIX-49 the shared-solution table", () => {
  it("is narrow enough for three offices in the main column", () => {
    expect(src).not.toContain("min-w-[820px]")
    expect(src).toContain("min-w-[600px]")
  })
  it("row labels are top-aligned, not pushed to the bottom of the row", () => {
    expect(src).toMatch(/const ROW_TH =[^\n]*\n?[^\n]*align-top/)
    expect(src).toContain('<th scope="row" className={ROW_TH}>')
  })
})
