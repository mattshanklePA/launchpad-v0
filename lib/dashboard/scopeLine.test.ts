import { describe, it, expect } from "vitest"
import { es2ScopeLine } from "@/lib/dashboard/scopeLine"

describe("es2ScopeLine", () => {
  it("says idea, never use case", () => {
    expect(es2ScopeLine("Enterprise Software and Services", 16, 16, false)).toBe("Enterprise Software and Services · 16 ideas live here")
    expect(es2ScopeLine("ES2", 1, 1, false)).toBe("ES2 · 1 idea lives here")
    expect(es2ScopeLine("AT&R", 4, 20, true)).toBe("AT&R · 4 of the enterprise's 20 ideas live here")
    expect(es2ScopeLine("AT&R", 4, 20, true)).not.toMatch(/use case/i)
  })
})
