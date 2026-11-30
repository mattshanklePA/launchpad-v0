import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"

const checkAlreadyHave = vi.fn()
vi.mock("@/app/already-have-actions", () => ({ checkAlreadyHave: (t: string) => checkAlreadyHave(t) }))

import { IntakeReadyCheckPanel } from "./intake-ready-check"
import { getGuidedSubmitGate } from "@/lib/guidedSubmitGate"
import { initialFormData, type FormData } from "@/lib/steps"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tenantCopy } from "@/lib/tenant/copy"
import type { AlreadyHaveView } from "@/lib/reuseCheck"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

beforeEach(() => {
  process.env.NEXT_PUBLIC_TENANT = "es2"
  checkAlreadyHave.mockReset()
  vi.useFakeTimers()
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  container = null
  root = null
  vi.useRealTimers()
  delete process.env.NEXT_PUBLIC_TENANT
})

const complete: FormData = {
  ...initialFormData,
  submitterName: "Jane Doe",
  submitterEmail: "jane@example.gov",
  submitterRole: "product_owner",
  submitterOffice: "atr",
  useCaseTitle: "Closeout file checker",
  useCaseDescription: "Flags incomplete closeout files.",
  isWithheld: "no",
  coreProblem: "Files are checked by hand.",
  problemDefinition: "Files are checked by hand.",
  affectedBusinessUnits: ["acws"],
  targetAudience: "product_owner",
  impactedUsersCount: "50_500",
  targetUserContext: "Specialists at field offices.",
  proposedSolution: "A model flags files.",
  solutionSummary: "A model flags files.",
  userValue: "Fewer reopened files.",
  businessValue: "Fewer findings.",
}

const TOOL: AlreadyHaveView = { id: "tool-closeout-checker", title: "Contract file closeout checker", officeLabel: "Army Training and Readiness", statusLine: "In use since June 2026", inMyScope: false }
const IDEA_IN: AlreadyHaveView = { id: "idea-1", title: "Roster helper", officeLabel: "HR", statusLine: "Approved 3 Mar 2026", inMyScope: true }
const IDEA_OUT: AlreadyHaveView = { id: "idea-2", title: "Other office idea", officeLabel: "LOG", statusLine: "Approved 4 Mar 2026", inMyScope: false }

function panel(fd: FormData, over: Partial<Parameters<typeof IntakeReadyCheckPanel>[0]> = {}) {
  return (
    <IntakeReadyCheckPanel
      formData={fd}
      onFieldChange={() => {}}
      gate={getGuidedSubmitGate(fd, es2)}
      isSubmitting={false}
      onSubmit={() => {}}
      onFixInChat={() => {}}
      {...over}
    />
  )
}

async function render(ui: ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => { root!.render(ui) })
  await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
  return container
}

const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll("button"))
const send = (el: HTMLElement) => buttons(el).find((b) => b.textContent?.trim() === "Send for review") as HTMLButtonElement
const radios = (el: HTMLElement) => Array.from(el.querySelectorAll('input[type="radio"]')) as HTMLInputElement[]
const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('[data-testid="ready-row"]')).map((r) => r.textContent ?? "")
const ROW = "You said what to do about similar work"

function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  act(() => {
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("F9-2b similar-work panel (ES2)", () => {
  it("with matches: shows them, none chosen, Send off until a choice", async () => {
    checkAlreadyHave.mockResolvedValue([TOOL, IDEA_IN])
    const el = await render(panel(complete))
    expect(el.textContent).toContain("Something similar may already exist")
    expect(el.textContent).toContain("Tools shown are sample data.")
    expect(el.textContent).toContain("Contract file closeout checker")
    expect(el.textContent).toContain("Owned by Army Training and Readiness")
    expect(el.textContent).toContain("In use since June 2026")
    expect(el.textContent).toContain("What do you want to do?")
    expect(radios(el)).toHaveLength(3)
    expect(radios(el).every((r) => !r.checked)).toBe(true)
    expect(rows(el).some((r) => r.includes(ROW) && r.includes("Missing"))).toBe(true)
    expect(send(el).disabled).toBe(true)
    act(() => radios(el)[2].click())
    expect(rows(el).some((r) => r.includes(ROW) && r.includes("Done"))).toBe(true)
    expect(send(el).disabled).toBe(false)
  })

  it("a tool shows what it does; an approved idea shows nothing extra", async () => {
    checkAlreadyHave.mockResolvedValue([TOOL])
    let el = await render(panel(complete))
    expect(el.textContent).toContain("What it does: Compares a contract file with the closeout checklist")
    act(() => root!.unmount())
    el.remove()
    checkAlreadyHave.mockResolvedValue([IDEA_IN])
    el = await render(panel(complete))
    expect(el.textContent).not.toContain("What it does")
  })

  it("Mine is different: empty box keeps Send off; three words open it", async () => {
    checkAlreadyHave.mockResolvedValue([TOOL])
    const el = await render(panel(complete))
    act(() => radios(el)[1].click())
    const box = el.querySelector('[data-testid="reuse-different"]') as HTMLInputElement
    expect(box).toBeTruthy()
    expect(el.textContent).toContain("How is it different?")
    expect(send(el).disabled).toBe(true)
    typeInto(box, "only two")
    expect(send(el).disabled).toBe(true)
    typeInto(box, "ours reads field files")
    expect(send(el).disabled).toBe(false)
  })

  it("a match outside the person's scope is plain text; one inside is a link", async () => {
    checkAlreadyHave.mockResolvedValue([IDEA_IN, IDEA_OUT, TOOL])
    const el = await render(panel(complete))
    const links = Array.from(el.querySelectorAll("a")).map((a) => a.textContent)
    expect(links).toEqual(["Roster helper"])
    expect(el.querySelector("a")?.getAttribute("href")).toBe("/submissions/idea-1")
    expect(el.textContent).toContain("Other office idea")
  })

  it("no matches: the Nothing similar line, no extra row", async () => {
    checkAlreadyHave.mockResolvedValue([])
    const el = await render(panel(complete))
    expect(el.textContent).toContain("Nothing similar found in approved ideas or tools in use.")
    expect(rows(el).some((r) => r.includes(ROW))).toBe(false)
    expect(radios(el)).toHaveLength(0)
    expect(send(el).disabled).toBe(false)
  })

  it("a failed read says so, adds no row, and does not block Send", async () => {
    checkAlreadyHave.mockRejectedValue(new Error("down"))
    const el = await render(panel(complete))
    expect(el.textContent).toContain("Could not check for similar work")
    expect(rows(el).some((r) => r.includes(ROW))).toBe(false)
    expect(send(el).disabled).toBe(false)
  })

  it("reports the choice, the text and the ids only", async () => {
    checkAlreadyHave.mockResolvedValue([TOOL, IDEA_IN])
    const onReuseChange = vi.fn()
    const el = await render(panel(complete, { onReuseChange }))
    act(() => radios(el)[1].click())
    typeInto(el.querySelector('[data-testid="reuse-different"]') as HTMLInputElement, "ours reads field files")
    const last = onReuseChange.mock.calls.at(-1)![0]
    expect(last).toEqual({
      sent: { choice: "mine_different", ids: ["tool-closeout-checker", "idea-1"], differenceText: "ours reads field files" },
      blocking: false,
    })
  })

  it("does not check before there is a title and a description", async () => {
    checkAlreadyHave.mockResolvedValue([])
    await render(panel({ ...complete, useCaseDescription: "" }))
    expect(checkAlreadyHave).not.toHaveBeenCalled()
  })

  it("checks once at first, not on every key press, and again after typing stops", async () => {
    checkAlreadyHave.mockResolvedValue([])
    await render(panel(complete))
    expect(checkAlreadyHave).toHaveBeenCalledTimes(1)
    for (const d of ["Flags incomplete closeout files a", "Flags incomplete closeout files ab", "Flags incomplete closeout files abc"]) {
      await act(async () => { root!.render(panel({ ...complete, useCaseDescription: d })) })
      await act(async () => { await vi.advanceTimersByTimeAsync(200) })
    }
    expect(checkAlreadyHave).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(checkAlreadyHave).toHaveBeenCalledTimes(2)
    // Same text again: no new read.
    await act(async () => { root!.render(panel({ ...complete, useCaseDescription: "Flags incomplete closeout files abc" })) })
    await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
    expect(checkAlreadyHave).toHaveBeenCalledTimes(2)
  })
})

describe("F9-2b tenant parity", () => {
  it("only ES2 turns it on, and only ES2 has the words", () => {
    expect(es2.features.alreadyHave).toBe(true)
    for (const t of [uspto, doc, dow]) {
      expect(t.features.alreadyHave).toBeFalsy()
      const c = tenantCopy(t)
      expect(c.alreadyHaveTitle).toBe("")
      expect(c.alreadyHaveNone).toBe("")
    }
    expect(tenantCopy(es2).alreadyHaveDifferent).toBe("Mine is different.")
  })

  for (const id of ["uspto", "doc", "dow"] as const) {
    it(`${id}: the panel renders nothing and nothing is checked`, async () => {
      process.env.NEXT_PUBLIC_TENANT = id
      checkAlreadyHave.mockResolvedValue([TOOL])
      const el = await render(panel(complete))
      expect(checkAlreadyHave).not.toHaveBeenCalled()
      expect(el.textContent).not.toContain("Something similar")
      expect(radios(el)).toHaveLength(0)
    })
  }
})
