// FIX-51 (ES2): the Status tab uses the same wide area as the tab row above it
// (FIX-33/34), so its panels line up with the tabs.
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"

const src = readFileSync("components/admin/investment-board.tsx", "utf8")

describe("FIX-51 Status lines up with the tab row", () => {
  it("the Status tab's outer block uses the shared wide area", () => {
    expect(src).toContain('<div data-testid="status-wide" className={`flex flex-wrap gap-5 ${WIDE_AREA}`}>')
  })
})
