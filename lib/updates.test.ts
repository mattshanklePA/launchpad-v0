import { describe, it, expect, vi } from "vitest"
import { buildUpdate, channelMessage, whyLine } from "@/lib/updates"
import { shortOffice } from "@/lib/combine"
import { notifyCombineDecision } from "@/lib/combineNotify"

const ctx = {
  decision: "consolidated" as const, decidedBy: "Avery Lang", decidedAt: "2026-12-04T15:00:00Z", reason: "Same problem.",
  ideaTitle: "Vendor Past-Performance Risk Scoring", combinedId: "c1", combinedTitle: "Supplier Past-Performance Risk Scoring",
  leadOfficeId: "bts", ownerName: "Andre Duval", memberCount: 3, officeIds: ["bts", "atr", "logfin"], leadIdeaOfficeId: "bts",
}
const person = (kind: any) => ({ email: "x@es2.demo", name: "X", why: "w", kind, submissionId: "m1" })

describe("the words of an update", () => {
  it("a sender, a closed-review reviewer and the lead reviewer read as in Updates.dc.html", () => {
    expect(buildUpdate(person("sender"), ctx)).toMatchObject({ title: "Your idea was combined into another", linkLabel: "Open the combined idea", link: "/submissions/c1" })
    expect(buildUpdate(person("reviewer"), ctx)).toMatchObject({ title: "A review you had open was closed", linkLabel: "See the combined idea" })
    expect(buildUpdate(person("lead_reviewer"), ctx)).toMatchObject({ title: "A combined idea is waiting for your review", linkLabel: "Review the combined idea" })
  })
  it("the submitter of the lead idea is told his idea leads, not that it was combined into another", () => {
    const lead = { ...person("sender"), submissionId: "lead1" }
    const u = buildUpdate(lead, { ...ctx, leadId: "lead1", ideaTitle: "Supplier Past-Performance Risk Scoring" })
    expect(u.title).toBe("Your idea now leads a combined idea")
    const offices = ctx.officeIds.map(shortOffice).join(", ")
    expect(u.body).toBe(`"Supplier Past-Performance Risk Scoring" now brings together 3 ideas from ${offices}. You stay the owner; the ${shortOffice("bts")} reviewer reviews it once.`)
    expect(u.body).not.toMatch(/is now part of/)
    expect(u.linkLabel).toBe("Open the combined idea")
    expect(u.link).toBe("/submissions/c1")
    // a sender of another member still reads the old notice
    expect(buildUpdate({ ...person("sender"), submissionId: "m2" }, { ...ctx, leadId: "lead1" }).title).toBe("Your idea was combined into another")
  })
  it("carries the decision maker, the day and the reason", () => {
    expect(whyLine(ctx)).toBe('Avery Lang, 4 Dec: "Same problem."')
    expect(buildUpdate(person("sender"), ctx).why).toBe('Avery Lang, 4 Dec: "Same problem."')
  })
  it("never names a use case, a rule or a vendor", () => {
    const all = JSON.stringify([...["sender", "reviewer", "lead_reviewer", "next_step_owner"].map((k) => buildUpdate(person(k), ctx)), buildUpdate(person("sender"), { ...ctx, decision: "keep_separate" }), buildUpdate(person("sender"), { ...ctx, undone: true })])
    expect(all).not.toMatch(/use case/i)
  })
  it("the channel message carries the same words and the reason", () => {
    const u = buildUpdate(person("sender"), ctx)
    const m = channelMessage(u, ctx)
    expect(m).toContain(u.body)
    expect(m).toContain("Reason: Same problem.")
  })
})

describe("notifyCombineDecision", () => {
  const rows = [buildUpdate(person("sender"), ctx), buildUpdate(person("reviewer"), ctx)]
  it("sends one message per person", async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    await notifyCombineDecision(() => ({ send }), rows, ctx)
    expect(send).toHaveBeenCalledTimes(2)
  })
  it("a failed send does not stop the next, and never throws", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const send = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(undefined)
    await expect(notifyCombineDecision(() => ({ send }), rows, ctx)).resolves.toBeUndefined()
    expect(send).toHaveBeenCalledTimes(2)
    err.mockRestore()
  })
})
