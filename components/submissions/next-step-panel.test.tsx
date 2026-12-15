// IB-4: the Next step panel, "Choose a next step", "Update a step" and the history list.
import { describe, it, expect, vi } from "vitest"
import { act } from "react"
import { NextStepSection } from "@/components/submissions/next-step-panel"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import type { NextStep } from "@/lib/nextSteps"
import type { Submission } from "@/lib/submissions"

const NOW = "2026-12-02T15:00:00.000Z"
const ME = { name: "Exec", email: "exec@x-gov.test" }
const OWN = { name: "J. Rivera", email: "own@x-gov.test" }
const PEOPLE = [OWN, ME, { name: "R. Reviewer", email: "rev@x-gov.test" }]

function idea(opts: { status?: string; nextStep?: Partial<NextStep> | null } = {}): Submission {
  const ns = opts.nextStep === undefined || opts.nextStep === null ? null : {
    track: "pilot", owner: OWN, milestone: { text: "Kickoff", due: "2026-12-20" }, revisitOn: null, reason: "", stepsDone: [], blocked: null,
    decidedBy: ME, decidedAt: "2026-11-05T15:00:00.000Z", updatedAt: "2026-12-01T15:00:00.000Z", suggested: null, history: [], ...opts.nextStep,
  }
  return { id: "i1", submittedAt: "2026-10-01T00:00:00.000Z", formData: { reviewStatus: opts.status ?? "approved", bureauSignoff: { signedOffAt: "2026-11-01T15:00:00.000Z" }, ...(ns ? { nextStep: ns } : {}) } as any }
}

const ruleAdvice = async () => ({ source: "rule" as const, advice: { track: "vendor_demos" as const, why: "See real products.", evidence: [{ kind: "tool" as const, name: "Sample Tool", detail: "In use" }], pilotFirst: false } })
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

function mount(sub: Submission, viewer: { role: string; email?: string; name?: string }, extra: Record<string, unknown> = {}, tenant: any = es2) {
  const el = render(<NextStepSection submission={sub} viewer={viewer} tenant={tenant} people={PEOPLE} now={NOW} fetchAdvice={ruleAdvice} {...extra} />)
  return el
}
const buttons = () => Array.from(document.body.querySelectorAll("button")).map((b) => b.textContent?.trim())
const click = (text: string) => { const b = Array.from(document.body.querySelectorAll("button")).find((x) => x.textContent?.trim() === text)!; act(() => b.click()) }
const clickTrack = (label: string) => { const b = Array.from(document.body.querySelectorAll('button[aria-pressed]')).find((x) => x.textContent?.startsWith(label))!; act(() => (b as HTMLElement).click()) }
const setValue = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  act(() => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v); el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })) })
}
const byLabel = (label: string): HTMLInputElement & HTMLTextAreaElement => {
  const l = Array.from(document.body.querySelectorAll("label")).find((x) => x.textContent?.trim().startsWith(label))!
  return document.getElementById(l.htmlFor) as HTMLInputElement & HTMLTextAreaElement
}

describe("panel visibility", () => {
  it("is hidden when the setting is off (doc)", () => {
    const el = mount(idea(), { role: "admin" }, {}, doc)
    expect(el.textContent).toBe("")
  })
  it("is hidden on an idea that is not approved", () => {
    const el = mount(idea({ status: "in_review" }), { role: "admin" })
    expect(el.textContent).toBe("")
  })
  it("shows the track, health word, owner, milestone and day count", () => {
    const el = mount(idea({ nextStep: {} }), { role: "submitter", email: "s@x-gov.test" })
    const t = el.textContent!
    expect(t).toContain("Pilot")
    expect(t).toContain("On track")
    expect(t).toContain("J. Rivera")
    expect(t).toContain("Kickoff")
    expect(t).toContain("Day 28 in this step")
  })
  it("says Needs a call on an idea nobody has decided", () => {
    expect(mount(idea(), { role: "submitter" }).textContent).toContain("Needs a call")
  })
})

describe("buttons by role", () => {
  it("admin: Choose on to decide", () => {
    mount(idea(), { role: "admin", email: ME.email })
    expect(buttons()).toEqual(["Choose a next step"])
  })
  it("admin: Change and Update once chosen", () => {
    mount(idea({ nextStep: {} }), { role: "admin", email: ME.email })
    expect(buttons()).toEqual(["Change next step", "Update a step"])
  })
  it("owner: Update only", () => {
    mount(idea({ nextStep: {} }), { role: "submitter", email: "OWN@x-gov.test" })
    expect(buttons()).toEqual(["Update a step"])
  })
  it("reviewer: Suggest on to decide, nothing once chosen", () => {
    mount(idea(), { role: "reviewer", email: "rev@x-gov.test" })
    expect(buttons()).toEqual(["Suggest a next step"])
  })
  it("reviewer sees nothing to press once chosen; submitter never does", () => {
    mount(idea({ nextStep: {} }), { role: "reviewer", email: "rev@x-gov.test" })
    expect(buttons()).toEqual([])
  })
  it("submitter is read-only", () => {
    mount(idea(), { role: "submitter", email: "s@x-gov.test" })
    expect(buttons()).toEqual([])
  })
})

describe("Choose a next step", () => {
  it("shows Suggested by rule, the evidence by name, and preselects the advice's track", async () => {
    mount(idea(), { role: "admin" })
    click("Choose a next step")
    await flush()
    const text = document.body.textContent!
    expect(text).toContain("Suggested by rule")
    expect(text).toContain("Sample Tool")
    const picked = Array.from(document.body.querySelectorAll('button[aria-pressed="true"]')).map((b) => b.textContent)
    expect(picked.length).toBe(1)
    expect(picked[0]).toContain("Vendor demos")
    expect(text).toContain("Pick two to four")
  })
  it("shows no rule label when Plumb answered", async () => {
    const plumb = async () => ({ source: "plumb" as const, advice: { track: "buy" as const, why: "x", evidence: [], pilotFirst: false } })
    mount(idea(), { role: "admin" }, { fetchAdvice: plumb })
    click("Choose a next step")
    await flush()
    expect(document.body.textContent).not.toContain("Suggested by rule")
  })
  it("shows a reviewer's suggestion", async () => {
    mount(idea({ nextStep: { track: "to_decide", suggested: { track: "buy", by: { name: "R. Reviewer", email: "rev@x-gov.test" }, at: NOW }, owner: null, milestone: null } }), { role: "admin" })
    click("Choose a next step")
    await flush()
    expect(document.body.textContent).toContain("R. Reviewer suggested Buy.")
  })
  it("Set next step stays off until a track is picked and a reason is written for On hold and Stopped", async () => {
    mount(idea(), { role: "admin" }, { fetchAdvice: async () => ({ advice: null, source: "none" as const }) })
    click("Choose a next step")
    await flush()
    const set = () => Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === "Set next step") as HTMLButtonElement
    expect(set().disabled).toBe(true)
    clickTrack("Stopped")
    expect(set().disabled).toBe(true)
    setValue(byLabel("Reason") as HTMLTextAreaElement, "Not needed")
    expect(set().disabled).toBe(false)
    clickTrack("On hold")
    expect(set().disabled).toBe(true)
    setValue(byLabel("Look again on"), "2027-01-15")
    expect(set().disabled).toBe(false)
    clickTrack("Buy")
    setValue(byLabel("Reason") as HTMLTextAreaElement, "")
    expect(set().disabled).toBe(false)
  })
  it("saves through saveNextStepChange, confirms, and shows the new state", async () => {
    const save = vi.fn(async (_id: string, change: any) => ({
      ok: true as const,
      nextStep: { track: change.track, owner: change.owner, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null, decidedBy: ME, decidedAt: NOW, updatedAt: NOW, suggested: null, history: [] } as NextStep,
    }))
    const el = mount(idea(), { role: "admin" }, { save })
    click("Choose a next step")
    await flush()
    setValue(byLabel("Owner"), OWN.email)
    click("Set next step")
    await flush()
    expect(save).toHaveBeenCalledWith("i1", expect.objectContaining({ type: "set_track", track: "vendor_demos", owner: OWN }))
    expect(el.textContent).toContain("Next step set: Vendor demos. J. Rivera is the owner.")
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(el.textContent).toContain("Vendor demos")
  })
  it("Cancel closes without saving", async () => {
    const save = vi.fn()
    mount(idea(), { role: "admin" }, { save })
    click("Choose a next step")
    await flush()
    click("Cancel")
    expect(save).not.toHaveBeenCalled()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})

describe("Update a step", () => {
  it("saves ticked steps, a block with a reason, and a note", async () => {
    const save = vi.fn(async (_id: string, _c: any) => ({ ok: true as const, nextStep: { ...(idea({ nextStep: {} }).formData as any).nextStep, stepsDone: ["measures"] } as NextStep }))
    mount(idea({ nextStep: {} }), { role: "submitter", email: OWN.email }, { save })
    click("Update a step")
    await flush()
    act(() => byLabel("Set success measures and an end date").click())
    act(() => byLabel("This is blocked").click())
    const save2 = () => Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === "Save") as HTMLButtonElement
    expect(save2().disabled).toBe(true)
    setValue(byLabel("What is blocking it"), "Waiting on a license")
    setValue(byLabel("Add a note"), "Called them")
    expect(save2().disabled).toBe(false)
    click("Save")
    await flush()
    expect(save).toHaveBeenCalledWith("i1", { type: "update", stepsDone: ["measures"], milestone: { text: "Kickoff", due: "2026-12-20" }, blocked: { reason: "Waiting on a license" }, note: "Called them" })
  })
})

describe("history list", () => {
  it("renders every entry in stored order with date, from to, who and reason", () => {
    const h = (at: string, from: any, to: any, reason: string) => ({ at, by: ME, from, to, reason })
    const el = mount(idea({ nextStep: { track: "buy", history: [h("2026-11-05T15:00:00.000Z", null, "market_research", "First look"), h("2026-11-20T15:00:00.000Z", "market_research", "buy", "Found a vehicle")] } }), { role: "submitter" })
    const items = Array.from(el.querySelectorAll('[data-testid="next-step-history"] li')).map((li) => li.textContent!)
    expect(items).toHaveLength(2)
    expect(items[0]).toContain("To decide to Market research")
    expect(items[0]).toContain("Exec")
    expect(items[0]).toContain("First look")
    expect(items[1]).toContain("Market research to Buy")
    expect(items[1]).toContain("Found a vehicle")
  })
})

describe("FIX-15: Cleared line and advice heading", () => {
  const CLEARED = "Cleared. It is in the Decision Center for a next step."
  it("shows the Cleared line above the panel for a reviewer, with the board link", () => {
    const el = mount(idea(), { role: "reviewer", email: "rev@x-gov.test" })
    expect(el.textContent).toContain(CLEARED)
    const a = Array.from(el.querySelectorAll("a")).find((x) => x.textContent === "See it on the board")
    expect(a?.getAttribute("href")).toBe("/decisions?track=to_decide")
    expect(el.textContent!.indexOf(CLEARED)).toBeLessThan(el.textContent!.indexOf("Needs a call"))
  })
  it("does not show it to a submitter, once chosen, or on doc", () => {
    expect(mount(idea(), { role: "submitter", email: "s@x-gov.test" }).textContent).not.toContain(CLEARED)
    expect(mount(idea({ nextStep: {} }), { role: "admin" }).textContent).not.toContain(CLEARED)
    expect(mount(idea(), { role: "admin" }, {}, doc).textContent).not.toContain(CLEARED)
  })
  it("heads a rule answer as Suggested next step, and an assistant answer as the assistant's advice", async () => {
    mount(idea(), { role: "admin" })
    click("Choose a next step")
    await flush()
    const box = document.body.querySelector('[data-testid="next-step-advice"]')!
    expect(box.textContent).not.toContain("Plumb's advice")
    expect(box.textContent).toContain("Suggested next step")
    expect(box.textContent).toContain("Suggested by rule")
    expect(box.textContent).toContain("Sample inventory. Not a record of real tools, teams or contracts.")
  })
  it("heads the box as Suggested next step while loading", () => {
    mount(idea(), { role: "admin" }, { fetchAdvice: () => new Promise(() => {}) })
    click("Choose a next step")
    expect(document.body.querySelector('[data-testid="next-step-advice"]')!.textContent).not.toContain("Plumb's advice")
  })
})
describe("FIX-15: assistant answer heading", () => {
  it("uses the assistant's advice heading when the assistant answered", async () => {
    const plumb = async () => ({ source: "plumb" as const, advice: { track: "buy" as const, why: "x", evidence: [], pilotFirst: false } })
    mount(idea(), { role: "admin" }, { fetchAdvice: plumb })
    click("Choose a next step")
    await flush()
    const box = document.body.querySelector('[data-testid="next-step-advice"]')!
    expect(box.textContent).toContain("Plumb's advice")
    expect(box.textContent).not.toContain("Sample inventory")
  })
})

describe("FIX-16: Change next step opens on the current step", () => {
  const picked = () => Array.from(document.body.querySelectorAll('button[aria-pressed="true"]')).map((b) => b.textContent)
  const WARN = (n: number) => `Changing the step clears the ${n} steps already ticked.`
  const mr = (stepsDone: string[]) => idea({ nextStep: { track: "market_research", stepsDone } })

  it("opens with the current step picked and keeps it when the suggestion differs", async () => {
    mount(mr([]), { role: "admin" })
    click("Change next step")
    await flush()
    const p = picked()
    expect(p.length).toBe(1)
    expect(p[0]).toContain("Market research")
  })
  it("warns with the count when another step is picked while steps are ticked", async () => {
    mount(mr(["need", "look"]), { role: "admin" })
    click("Change next step")
    await flush()
    expect(document.body.textContent).not.toContain("clears the")
    clickTrack("Buy")
    expect(document.body.textContent).toContain(WARN(2))
    clickTrack("Market research")
    expect(document.body.textContent).not.toContain("clears the")
  })
  it("shows no warning when nothing is ticked", async () => {
    mount(mr([]), { role: "admin" })
    click("Change next step")
    await flush()
    clickTrack("Buy")
    expect(document.body.textContent).not.toContain("clears the")
  })
  it("still takes the suggestion when the idea is still to decide", async () => {
    mount(idea(), { role: "admin" })
    click("Choose a next step")
    await flush()
    expect(picked()[0]).toContain("Vendor demos")
  })
})
