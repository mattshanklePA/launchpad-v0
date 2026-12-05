// FIX-40 (ES2): "Who is told" says only what the app does. The outside channel
// is a placeholder that sends nothing (CTO, 5 Dec), so the line names Keystone only.
import { describe, it, expect } from "vitest"
import { combineCopy } from "./combineCopy"

describe("FIX-40 told line", () => {
  it("names Keystone only and no outside channel", () => {
    expect(combineCopy.toldChannel).toBe("In Keystone, as an update on each person's My work.")
    expect(combineCopy.toldChannel).not.toMatch(/channel|email|chat/i)
  })
})
