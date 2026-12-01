import { describe, it, expect } from "vitest"
import { findAlreadyHave } from "@/lib/alreadyHave"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import { tokenize } from "@/lib/similarity"
import type { Submission } from "@/lib/submissions"

const draft = (formData: Record<string, unknown>, id?: string) => ({ id, formData })

const CLOSEOUT = {
  useCaseTitle: "Check closeout files for missing items",
  useCaseDescription:
    "Before a contract file goes to closeout, check it against the closeout checklist and list the missing or unsigned items for the specialist.",
}
const BRIEF_TEXT =
  "One-page briefs on new guidance. When a long guidance document arrives, draft a one-page brief of what changed and who it affects, for a staff member to check before it goes out."

const idea = (id: string, status: string, text: string, extra: Record<string, unknown> = {}): Submission =>
  ({
    id,
    submittedAt: "2026-07-01T12:00:00Z",
    status,
    businessUnit: "atr",
    formData: { useCaseTitle: text, ...extra },
  }) as unknown as Submission

describe("findAlreadyHave (F9-1, #370)", () => {
  it("matches the closeout checking tool and not an unrelated tool", () => {
    const r = findAlreadyHave(draft(CLOSEOUT), es2, [])
    expect(r.length).toBeGreaterThan(0)
    expect(r[0].kind).toBe("tool")
    expect(r[0].title).toMatch(/closeout/i)
    expect(r[0].whatItDoes).toBeTruthy()
    expect(r[0].officeLabel).toBe("Acquisition, Training and Readiness (AT&R)")
    expect(r[0].statusLine).toMatch(/^In use since [A-Z][a-z]+ 20\d\d$/)
    const ids = r.map((m) => m.id)
    expect(ids).not.toContain("tool-meeting-notes")
  })

  it("does not list generic words as match words", () => {
    const banned = ["guidance", "brief", "policy", "update", "summary", "plain-language", "analyst"].flatMap((w) => tokenize(w))
    for (const t of es2.toolsInUse ?? []) {
      const words = t.matchWords.flatMap((w) => tokenize(w))
      for (const b of banned) expect(words, `${t.id}: ${b}`).not.toContain(b)
    }
  })

  it("finds no tool for the guidance-brief draft", () => {
    expect(findAlreadyHave(draft({ useCaseTitle: BRIEF_TEXT }), es2, [])).toEqual([])
  })

  it("gives the same match for a guided idea written in problemDefinition and solutionSummary", () => {
    const a = findAlreadyHave(draft(CLOSEOUT), es2, [])
    const b = findAlreadyHave(
      draft({
        problemDefinition: CLOSEOUT.useCaseTitle,
        solutionSummary: CLOSEOUT.useCaseDescription,
      }),
      es2,
      [],
    )
    expect(b.length).toBeGreaterThan(0)
    expect(b).toEqual(a)
  })

  it("reads all six text fields", () => {
    for (const f of ["useCaseTitle", "useCaseDescription", "coreProblem", "proposedSolution", "problemDefinition", "solutionSummary"]) {
      const r = findAlreadyHave(draft({ [f]: `${CLOSEOUT.useCaseTitle}. ${CLOSEOUT.useCaseDescription}` }), es2, [])
      expect(r.length, f).toBeGreaterThan(0)
    }
  })

  it("returns at most three matches, in the same order every run", () => {
    const text = (es2.toolsInUse ?? []).flatMap((t) => t.matchWords).join(" ")
    const a = findAlreadyHave(draft({ useCaseDescription: text }), es2, [])
    const b = findAlreadyHave(draft({ useCaseDescription: text }), es2, [])
    expect(a.length).toBe(3)
    expect(a).toEqual(b)
  })

  it("returns none for a draft under eight meaningful words", () => {
    expect(findAlreadyHave(draft({ useCaseTitle: "closeout checklist missing unsigned" }), es2, [])).toEqual([])
  })

  it("can match an approved idea, never one that is not approved, never the draft itself", () => {
    const text = CLOSEOUT.useCaseTitle + ". " + CLOSEOUT.useCaseDescription
    const approved = idea("i-1", "approved", text)
    const pending = idea("i-2", "in_review", text)
    const none = { ...es2, toolsInUse: undefined }
    const hit = findAlreadyHave(draft({ useCaseTitle: text }), none, [approved, pending])
    expect(hit.map((m) => m.id)).toEqual(["i-1"])
    expect(hit[0].kind).toBe("idea")
    expect(hit[0].officeLabel).toBe("Acquisition, Training and Readiness (AT&R)")
    expect(findAlreadyHave(draft({ useCaseTitle: text }, "i-1"), none, [approved])).toEqual([])
  })

  it("words the status line with and without a sign-off time", () => {
    const text = CLOSEOUT.useCaseTitle + ". " + CLOSEOUT.useCaseDescription
    const none = { ...es2, toolsInUse: undefined }
    const signed = idea("i-3", "approved", text, { bureauSignoff: { signedOffAt: "2026-08-02T15:00:00Z" } })
    expect(findAlreadyHave(draft({ useCaseTitle: text }), none, [signed])[0].statusLine).toBe("Approved 2 Aug 2026")
    const unsigned = idea("i-4", "approved", text)
    expect(findAlreadyHave(draft({ useCaseTitle: text }), none, [unsigned])[0].statusLine).toBe("Approved")
  })

  it("does not match unrelated ES2 sample ideas", () => {
    const approved = es2SeedSubmissions.filter((s) => s.status === "approved" || (s.formData as { reviewStatus?: string }).reviewStatus === "approved")
    expect(approved.length).toBeGreaterThan(0)
    const none = { ...es2, toolsInUse: undefined }
    const r = findAlreadyHave(
      draft({ useCaseTitle: "Forecast barracks heating fuel deliveries from weather records and past consumption for each installation" }),
      none,
      approved,
    )
    expect(r).toEqual([])
  })

  it("matches a seed approved idea restated closely", () => {
    const seed = es2SeedSubmissions.find((s) => s.id === "es2-acws-clause-recommendation")!
    const fd = seed.formData as Record<string, unknown>
    const none = { ...es2, toolsInUse: undefined }
    const r = findAlreadyHave(
      draft({ useCaseTitle: fd.useCaseTitle, useCaseDescription: fd.useCaseDescription, coreProblem: fd.coreProblem }, "new"),
      none,
      [seed],
    )
    expect(r.map((m) => m.id)).toEqual([seed.id])
  })

  it("returns an empty list for every tenant with no tools and no approved ideas", () => {
    for (const t of [uspto, doc, dow, es2]) {
      const bare = { ...t, toolsInUse: undefined }
      expect(findAlreadyHave(draft(CLOSEOUT), bare, [])).toEqual([])
    }
    for (const t of [uspto, doc, dow]) expect(findAlreadyHave(draft(CLOSEOUT), t, [])).toEqual([])
  })
})

describe("ES2 sample tools", () => {
  it("has six to eight tools over at least four offices, all with declared office and program", () => {
    const tools = es2.toolsInUse ?? []
    expect(tools.length).toBeGreaterThanOrEqual(6)
    expect(tools.length).toBeLessThanOrEqual(8)
    expect(new Set(tools.map((t) => t.office)).size).toBeGreaterThanOrEqual(4)
    expect(new Set(tools.map((t) => t.id)).size).toBe(tools.length)
    for (const t of tools) {
      const unit = es2.unit.options.find((o) => o.value === t.office)
      expect(unit, t.id).toBeDefined()
      if (t.program) expect(unit!.offices?.some((o) => o.value === t.program), t.id).toBe(true)
      expect(t.since, t.id).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
    }
  })

  it("F9-2b turns the alreadyHave setting on for ES2 only", () => {
    expect(es2.features.alreadyHave).toBe(true)
  })

  it("uses no product, vendor, cloud brand or AI model names", () => {
    const text = JSON.stringify(es2.toolsInUse)
    expect(text).not.toMatch(
      /—|Oracle|SAP|Microsoft|AWS|Amazon|Azure|Salesforce|ServiceNow|Google|Jira|Slack|Teams|Zoom|Adobe|IBM|GPT|OpenAI|Claude|Anthropic|Gemini|Llama|Copilot|Army Enterprise/i,
    )
  })

  it("leaves the other tenants without tools", () => {
    for (const t of [uspto, doc, dow]) {
      expect(t.toolsInUse).toBeUndefined()
      expect(t.features.alreadyHave).toBeUndefined()
    }
  })
})

describe("findAlreadyHave, open ideas (FIX-11)", () => {
  const text = "Check closeout files for missing items before closeout against the checklist for the specialist"
  it("matches an open idea the caller passed in, labeled with its status", () => {
    const r = findAlreadyHave(draft({ useCaseTitle: text }), { ...es2, toolsInUse: [] }, [], [idea("open-1", "in_review", text)])
    expect(r.map((m) => m.id)).toEqual(["open-1"])
    expect(r[0].statusLine).toBe("In review")
  })
  it("never matches a draft or a rejected idea passed as open", () => {
    const r = findAlreadyHave(draft({ useCaseTitle: text }), { ...es2, toolsInUse: [] }, [], [
      idea("d", "draft", text),
      idea("x", "rejected", text),
    ])
    expect(r).toEqual([])
  })
  it("with no open ideas passed, behaves exactly as before", () => {
    const r = findAlreadyHave(draft({ useCaseTitle: text }), { ...es2, toolsInUse: [] }, [])
    expect(r).toEqual([])
  })
  it("finds the AT&R closeout idea in review when the guided draft carries its problem text (the reviewer's case, 1 Dec)", () => {
    const target = es2SeedSubmissions.find(
      (s) => (s.formData as Record<string, unknown>).useCaseTitle === "Contract File Completeness Check Before Closeout",
    )!
    const r = findAlreadyHave(
      draft({
        useCaseDescription: [
          "Contract File Closeout Completeness Checklist",
          "A checklist tool that reviews a contract file before closeout and flags missing documents so contract specialists can close files completely and on time.",
          "Contract specialists close out contract files by hand and miss required documents, which are found late in audits and cause rework.",
        ].join("\n"),
      }),
      es2,
      [],
      [target],
    )
    expect(r.map((m) => m.id)).toContain(target.id)
  })
})
