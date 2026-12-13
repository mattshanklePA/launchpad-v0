import { describe, it, expect } from "vitest"
import { createHash } from "node:crypto"
import { demoSeedSubmissions, demoSeedEmails } from "@/lib/seedSubmissionsDemo"
import { es2 } from "@/lib/tenant/es2"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { getStatus } from "@/lib/reviewWorkflow"
import { readNextStep, trackOf } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

// U3-5 (#497): the demo site's sample next steps, and a pin that ES2's board did not change.

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex")

export function boardCount(set: Submission[]) {
  const cleared = set.filter((s) => getStatus(s) === "approved")
  const withStep = cleared.filter((s) => readNextStep(s) !== null)
  return { cleared: cleared.length, withNextStep: withStep.length, waiting: cleared.length - withStep.length }
}

describe("demo site sample next steps (U3-5)", () => {
  const cleared = demoSeedSubmissions.filter((s) => getStatus(s) === "approved")

  it("every cleared idea with a next step has an owner and a date", () => {
    const withStep = cleared.filter((s) => readNextStep(s))
    expect(withStep.length).toBeGreaterThan(0)
    for (const s of withStep) {
      const n = readNextStep(s)!
      expect(n.owner?.name, s.id).toBeTruthy()
      expect(demoSeedEmails, `${s.id} owner`).toContain(n.owner!.email)
      expect(n.owner!.email, s.id).toMatch(/@agency\.example$/)
      expect(n.milestone?.due, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(n.decidedAt, s.id).toBeTruthy()
    }
  })

  it("at least two cleared ideas have no next step yet, so the still-waiting state shows", () => {
    const waiting = cleared.filter((s) => !readNextStep(s))
    expect(waiting.length).toBeGreaterThanOrEqual(2)
    for (const s of waiting) expect(trackOf(s), s.id).toBe("to_decide")
  })

  it("no next step is dated before the idea was cleared", () => {
    for (const s of cleared.filter((x) => readNextStep(x))) {
      const signed = (s.formData as unknown as { bureauSignoff: { signedOffAt: string } }).bureauSignoff.signedOffAt
      expect(readNextStep(s)!.decidedAt! >= signed, s.id).toBe(true)
    }
  })

  it("only cleared ideas carry a next step", () => {
    for (const s of demoSeedSubmissions.filter((x) => getStatus(x) !== "approved")) expect(readNextStep(s), s.id).toBeNull()
  })

  it("the count of cleared ideas with a next step and still waiting is pinned", () => {
    expect(boardCount(demoSeedSubmissions)).toEqual({ cleared: 11, withNextStep: 8, waiting: 3 })
  })

  it("no sample next step names a marketplace or an Army word", () => {
    const text = JSON.stringify(cleared.map((s) => readNextStep(s)))
    expect(text).not.toMatch(/Tradewinds|Army|ES2|Commerce|USPTO|marketplace/i)
  })
})

describe("ES2's board did not change (U3-5)", () => {
  it("ES2's board words, inventory and sample next steps match what they were before U3-5", () => {
    const c = es2.copy as Record<string, string>
    expect(hash({ plumbInsideGates: c.plumbInsideGates, nextStepHelp: es2.nextStepHelp })).toBe("2dac7fca5d5dfbf916c5c86bbf069cf32a239aed017e22cc77549c76656f8496")
    expect(hash(es2.itInventory)).toBe("ec9cf8e2a1f4c5616686781035b302ec73aadca1d72b7f3dbe6e35a9e7860cf1")
    // Dates move with the reset time, so the pin reads everything but the dates.
    const rows = es2SeedSubmissions.map((s) => {
      const n = readNextStep(s)
      return [s.id, n && { track: n.track, owner: n.owner, milestone: n.milestone?.text, reason: n.reason, stepsDone: n.stepsDone, blocked: n.blocked?.reason ?? null, suggested: n.suggested && [n.suggested.track, n.suggested.by], history: n.history.map((e) => [e.by, e.from, e.to, e.reason, e.note ?? null, e.update?.stepsDone ?? null]) }]
    })
    expect(rows.filter((r) => r[1]).length).toBe(7)
    expect(hash(rows)).toBe("9f6609aeb4e5ca96ca4a0d678207f9cd9b93196875d00e469eacf8bb51b2b816")
  })
})
