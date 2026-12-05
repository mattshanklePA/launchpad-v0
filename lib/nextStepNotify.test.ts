// IB-6: telling the owner when a next step is set. It must never fail the save.
import { describe, it, expect, vi } from "vitest"
import { notifyNextStepOwner } from "@/lib/nextStepNotify"
import type { NextStep } from "@/lib/nextSteps"

const P = { name: "Pat", email: "pat@example.test" }
const ns = (owner: NextStep["owner"]): NextStep => ({ track: "pilot", owner, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: P, decidedAt: "x", updatedAt: "x", suggested: null, history: [] })

describe("notifyNextStepOwner", () => {
  it("sends one message naming the idea, the step and the owner", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    await notifyNextStepOwner({ send }, "Supplier scoring", ns({ name: "Sam", email: "s@x.test" }))
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0]).toContain("Supplier scoring")
    expect(send.mock.calls[0][0]).toContain("Pilot")
    expect(send.mock.calls[0][0]).toContain("Sam")
  })
  it("sends nothing when there is no owner", async () => {
    const send = vi.fn()
    await notifyNextStepOwner({ send }, "X", ns(null))
    expect(send).not.toHaveBeenCalled()
  })
  it("swallows a failure", async () => {
    const send = vi.fn().mockRejectedValue(new Error("down"))
    await expect(notifyNextStepOwner({ send }, "X", ns({ name: "Sam", email: "s@x.test" }))).resolves.toBeUndefined()
  })
  it("swallows a notifier that throws at once", async () => {
    const send = vi.fn(() => { throw new Error("boom") })
    await expect(notifyNextStepOwner({ send } as any, "X", ns({ name: "Sam", email: "s@x.test" }))).resolves.toBeUndefined()
  })
})
