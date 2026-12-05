// FIX-52 (ES2): a big number with a unit ("11 days") stays on one line; the words beside it wrap instead.
import { describe, it, expect } from "vitest"
import { render } from "./test-utils"
import { MeasurePanel } from "./index"

describe("FIX-52 big number on one line", () => {
  it("the big number does not wrap or shrink", () => {
    const el = render(<MeasurePanel number="5" title="Median time to decision" question="q" bigNumber="11 days" meaning="from submission to decision, middle value" />)
    const big = el.querySelector(".ks-big-number") as HTMLElement
    expect(big.textContent).toBe("11 days")
    expect(big.className).toContain("whitespace-nowrap")
    expect(big.className).toContain("shrink-0")
  })
})
