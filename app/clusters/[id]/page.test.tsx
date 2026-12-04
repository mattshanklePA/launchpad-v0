// RD-4: the dedicated duplicate-cluster page. DashboardShell chrome is
// mocked to a passthrough (dashboard-shell.test.tsx already covers the shell
// itself); everything else — clustering, the header/signals/members/decision
// pieces, and the write path — is real, run against a `doc`-tenant fixture
// (bureau tier required for clusterDuplicates to ever return a cluster).

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { initialFormData, type FormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"

let paramsId = "m1"
const push = vi.fn()
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: paramsId }),
  useRouter: () => ({ push: (...a: unknown[]) => push(...a), replace: () => {} }),
  usePathname: () => "/clusters/m1",
}))

type MockSession = { userId: string; email: string; name: string; role: "admin" | "reviewer" | "submitter"; loggedInAt: string } | null
let mockSession: MockSession = {
  userId: "u1",
  email: "jane@doc.gov",
  name: "Jane Reviewer",
  role: "reviewer",
  loggedInAt: new Date(0).toISOString(),
}

vi.mock("@/lib/auth", () => ({
  ensureSeeded: () => {},
  getSession: () => mockSession,
  hasAdminAccess: (s: MockSession) => !!s && (s.role === "admin" || s.role === "reviewer"),
}))

vi.mock("@/components/data-provider", () => ({
  DataProvider: ({ children }: { children: React.ReactNode }) => children,
  useDataProvider: () => ({ loaded: true, refetchSubmissions: () => Promise.resolve() }),
}))

vi.mock("@/components/dashboard/dashboard-shell", () => ({
  DashboardShell: ({ children, breadcrumb }: { children: React.ReactNode; breadcrumb: string }) => (
    <div data-testid="shell" data-breadcrumb={breadcrumb}>
      {children}
    </div>
  ),
}))

const patchSubmissionFormData = vi.fn().mockResolvedValue(true)
let submissions: Submission[] = []
vi.mock("@/lib/submissions", () => ({
  getSubmissions: () => submissions,
  patchSubmissionFormData: (id: string, patch: Record<string, unknown>) => patchSubmissionFormData(id, patch),
}))

const assessCluster = vi.fn()
vi.mock("@/app/cluster-actions", () => ({
  assessCluster: (...args: unknown[]) => assessCluster(...args),
}))

import ClusterPage from "./page"
import { BandHost } from "@/components/cockpit/test-utils"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { clusterDuplicates } from "@/lib/rationalization"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

function member(
  id: string,
  overrides: Partial<FormData> & { businessUnit: string; submittedAt?: string; status?: string },
): Submission {
  const { businessUnit, submittedAt, status, ...formOverrides } = overrides
  return {
    id,
    submittedAt: submittedAt || "2026-01-01T00:00:00.000Z",
    status: status || "submitted",
    businessUnit,
    formData: {
      ...initialFormData,
      submitterOffice: businessUnit,
      // High mutual token overlap (shared coreProblem) so every pair clears
      // ROLLUP_DUPLICATE_THRESHOLD (0.25) and all three land in one cluster.
      coreProblem: "alpha bravo charlie delta echo foxtrot golf hotel india juliet",
      proposedSolution: "risk score built from shared vendor history",
      ...formOverrides,
    } as FormData,
  }
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_TENANT = "doc"
  paramsId = "m1"
  push.mockClear()
  patchSubmissionFormData.mockClear()
  assessCluster.mockReset()
  assessCluster.mockResolvedValue({
    recommendation: "keep_separate",
    headline: "Keep them separate, and link them.",
    reasons: ["One.", "Two.", "Three."],
    tradeoff: "Consolidating would lose each program office's own approval record.",
  })
  submissions = [
    // m1: earliest submittedAt, status "submitted" (lowest STATUS_ORDER index) -> "Oldest", and the tentative lead (smallest id).
    member("m1", {
      businessUnit: "census",
      useCaseTitle: "Supplier Past-Performance Risk Scoring Before Award",
      submittedAt: "2026-01-01T00:00:00.000Z",
      status: "submitted",
      submitterName: "Andre Duval",
    }),
    // m2: latest submittedAt, status "approved" (highest STATUS_ORDER index) -> "Furthest along".
    member("m2", {
      businessUnit: "ita",
      useCaseTitle: "Vendor Past-Performance Risk Scoring",
      submittedAt: "2026-03-01T00:00:00.000Z",
      status: "approved",
      submitterName: "Ruth Ellery",
    }),
    // m3: middle submittedAt, status "in_review" -> no derived tag.
    member("m3", {
      businessUnit: "nist",
      useCaseTitle: "Vendor Past-Performance Risk Scoring For Supply Awards",
      submittedAt: "2026-02-01T00:00:00.000Z",
      status: "in_review",
      submitterName: "Priya Raman",
    }),
  ]
})

afterEach(() => {
  if (root) act(() => root!.unmount())
  if (container) container.remove()
  container = null
  root = null
  delete process.env.NEXT_PUBLIC_TENANT
})

function render(ui: ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
  return container
}

async function flush(el: HTMLElement) {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
  return el
}

describe("/clusters/[id]", () => {
  it("shows a quiet not-found card with a link back to /home for an unknown cluster id", async () => {
    paramsId = "does-not-exist"
    const el = await flush(render(<ClusterPage />))
    expect(el.textContent).toContain("Cluster not found")
    const link = el.querySelector("a[href='/home']")
    expect(link).not.toBeNull()
  })

  it("shows the not-found card for tenants without a bureau tier (uspto/dow never form clusters)", async () => {
    process.env.NEXT_PUBLIC_TENANT = "uspto"
    const el = await flush(render(<ClusterPage />))
    expect(el.textContent).toContain("Cluster not found")
  })

  it("renders the header, three members with the lead first and the derived tags, and the decision buttons", async () => {
    const el = await flush(render(<ClusterPage />))

    // Header (item 2): count word title + pending eyebrow with the match %.
    expect(el.textContent).toContain("Three use cases, one problem")
    expect(el.textContent).toContain("Rationalization pending")

    // Header (issue #213 item 10): the explanation spells the count out too,
    // the same word the title derives — not the digit ("All 3 ... or 3
    // efforts" read as a second, disagreeing count on the same card).
    expect(el.textContent).toContain("All three were flagged")
    expect(el.textContent).toContain("or three efforts that stay separate")
    expect(el.textContent).not.toMatch(/All 3 |or 3 efforts/)

    // Members (item 5): all three titles present, lead (m1, the smallest id) first.
    const titles = Array.from(el.querySelectorAll(".font-heading")).map((n) => n.textContent)
    const m1Index = titles.findIndex((t) => t === "Supplier Past-Performance Risk Scoring Before Award")
    const m2Index = titles.findIndex((t) => t === "Vendor Past-Performance Risk Scoring")
    expect(m1Index).toBeGreaterThanOrEqual(0)
    expect(m1Index).toBeLessThan(m2Index)
    expect(el.textContent).toContain("Lead if consolidated")
    expect(el.textContent).toContain("Oldest")
    expect(el.textContent).toContain("Furthest along")

    // Decision (item 6): both buttons, pre-decision.
    const buttons = Array.from(el.querySelectorAll("button")).map((b) => b.textContent)
    expect(buttons).toContain("Keep separate and link")
    expect(buttons).toContain("Consolidate into lead")

    // Decision footer (RD-8, issue #218 item 10): spells the count out too.
    expect(el.textContent).toContain("Either choice clears the block on all three.")
    expect(el.textContent).not.toContain("on all 3.")
  })

  it("clicking 'Keep separate and link' writes the same patch RationalizationPanel writes, to every member", async () => {
    const el = await flush(render(<ClusterPage />))
    const button = Array.from(el.querySelectorAll("button")).find((b) => b.textContent === "Keep separate and link")!

    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(patchSubmissionFormData).toHaveBeenCalledTimes(3)
    const calledIds = patchSubmissionFormData.mock.calls.map((c) => c[0]).sort()
    expect(calledIds).toEqual(["m1", "m2", "m3"])
    for (const call of patchSubmissionFormData.mock.calls) {
      const patch = call[1] as { rationalization: Record<string, unknown> }
      expect(patch.rationalization).toMatchObject({
        clusterId: "m1",
        decision: "keep_separate",
        decidedBy: "Jane Reviewer",
      })
      expect(patch.rationalization.leadSubmissionId).toBeUndefined()
    }
  })

  it("renders Plumb's recommendation from assessCluster", async () => {
    const el = await flush(render(<ClusterPage />))
    expect(assessCluster).toHaveBeenCalled()
    expect(el.textContent).toContain("Plumb recommends") // doc fixture: default wording
    expect(el.textContent).toContain("Keep them separate, and link them.")
  })
  // F8-2 (#354)
  it("doc: no profile section", async () => {
    const el = await flush(render(<ClusterPage />))
    expect(el.textContent).not.toContain("Could they share one solution?")
  })

  it("ES2: the supplier group shows the profile section below the reasons", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    submissions = es2SeedSubmissions.filter((x) => x.id.includes("supplier") || x.id.includes("vendor-past"))
    const cluster = clusterDuplicates(submissions).find((c) => c.memberIds.length === 3)
    expect(cluster).toBeTruthy()
    paramsId = cluster!.id
    const el = await flush(render(<ClusterPage />))
    const text = el.textContent!
    expect(text).toContain("Could they share one solution?")
    expect(text.indexOf("Why these look like the same effort")).toBeLessThan(text.indexOf("Could they share one solution?"))
    expect(el.querySelectorAll("tbody tr")).toBeTruthy()
    expect(el.querySelectorAll("[data-profile-scroll] thead th")).toHaveLength(3)
  })
})

// FIX-27: the group screen in ES2 words, and a decision returns to the groups list.
// FIX-28: the ES2 decision goes through /api/combine, with a required reason.
const fetchMock = vi.fn()
const setReason = (el: HTMLElement, value: string) => {
  const area = el.querySelector("textarea")!
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!
  act(() => {
    setter.call(area, value)
    area.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
const buttonsStartingWith = (el: HTMLElement, label: string) => [...el.querySelectorAll("button")].filter((b) => (b.textContent ?? "").startsWith(label))
const settle = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() }
beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true, told: [{ name: "A", why: "x" }] }) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe("/clusters/[id] FIX-27 (ES2)", () => {
  const es2Group = () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    submissions = es2SeedSubmissions.filter((x) => x.id.includes("supplier") || x.id.includes("vendor-past"))
    paramsId = clusterDuplicates(submissions).find((c) => c.memberIds.some((id) => id.includes("supplier")))!.id
  }
  it("the table header is Idea and the intro does not say duplicate detector", async () => {
    es2Group()
    const el = await flush(render(<ClusterPage />))
    const heads = [...el.querySelectorAll("th")].map((h) => h.textContent)
    expect(heads).toContain("Idea")
    expect(heads).not.toContain("Use case")
    const intro = el.querySelector('[data-cockpit="cluster-explanation"]')!.textContent!
    expect(intro).not.toContain("duplicate detector")
    expect(intro).toContain("None of the three ideas can be approved until you make one the lead or record that they are different.")
  })
  it("Keep separate and link returns to the groups list", async () => {
    es2Group()
    const el = await flush(render(<ClusterPage />))
    await act(async () => { buttonsStartingWith(el, "Keep separate and link")[0].click() }) // the option
    setReason(el, "Different data and buying paths.")
    const confirm = buttonsStartingWith(el, "Keep separate and link").pop()!
    await act(async () => { confirm.click(); await settle() })
    const call = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(call.action).toBe("keep_separate")
    expect(call.reason).toBe("Different data and buying paths.")
    expect(push).toHaveBeenCalledWith("/clusters")
  })
  it("doc stays on the page after a decision, and keeps its words", async () => {
    const el = await flush(render(<ClusterPage />))
    expect(el.textContent).toContain("were flagged as the same effort by the duplicate detector")
    const keep = [...el.querySelectorAll("button")].find((b) => b.textContent === "Keep separate and link")!
    await act(async () => {
      keep.click()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(push).not.toHaveBeenCalled()
  })
})

// MOCK-4: the overlap group matches docs/design/cockpit/Overlap-Profiles.dc.html (ES2 only).
describe("/clusters/[id] MOCK-4 (ES2)", () => {
  const text = (el: HTMLElement) => el.textContent ?? ""
  const es2Group = (office: string | undefined) => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    mockSession = { ...mockSession!, businessUnit: office, role: "reviewer" } as MockSession
    submissions = es2SeedSubmissions.filter((x) => x.id.includes("supplier") || x.id.includes("vendor-past"))
    paramsId = clusterDuplicates(submissions).find((c) => c.memberIds.some((id) => id.includes("supplier")))!.id
  }
  const open = async () => {
    const el = await flush(render(<BandHost><ClusterPage /></BandHost>))
    return el
  }
  afterEach(() => {
    mockSession = { userId: "u1", email: "jane@doc.gov", name: "Jane Reviewer", role: "reviewer", loggedInAt: new Date(0).toISOString() }
  })

  it("reviewer: the band says review step 1 of 5 and asks the question", async () => {
    es2Group("ita")
    const el = await open()
    expect(el.querySelector('[data-band="eyebrow"]')!.textContent).toMatch(/^REVIEW · .+ · STEP 1 OF 5$/)
    expect(el.querySelector("h1")!.textContent).toBe("Is this one effort, or three?")
  })

  it("the sections run: Plumb's read, reasons, profiles, choice, ideas table", async () => {
    es2Group("ita")
    const t = text(await open())
    const order = ["Plumb's read · advice, not a decision", "Why these look like the same effort", "Could they share one solution?", "Your choice", "Idea"]
    const at = order.map((w) => t.indexOf(w))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it("the reasons are three plain lines with quoted phrases, no percentage or shared words", async () => {
    es2Group("ita")
    const el = await open()
    const t = text(el)
    for (const w of ["Same problem", "Same users", "Same data"]) expect(t).toContain(w)
    expect(el.querySelectorAll('[data-overlap-reason]')).toHaveLength(3)
    expect(t).not.toContain("Why these matched")
    expect(t).not.toContain("Shared terms")
    expect(t).not.toContain("overall")
    expect(t).not.toMatch(/\d+%/)
    expect(el.querySelector('[data-overlap-reason="problem"]')!.textContent).toContain('"')
  })

  it("Plumb's read is one panel with the plain label", async () => {
    es2Group("ita")
    const el = await open()
    expect(el.querySelectorAll('[data-overlap-read]')).toHaveLength(1)
    expect(text(el)).toContain("Keep them separate, and link them.")
    expect(text(el)).not.toContain("Plumb's advice")
  })

  it("profile columns are headed 'this one' and carry no sample note", async () => {
    es2Group("ita")
    const el = await open()
    const heads = [...el.querySelectorAll("[data-profile-scroll] thead th")].map((h) => h.textContent ?? "")
    expect(heads.filter((h) => h.endsWith("· this one"))).toHaveLength(1)
    // (No profile gap in this group; "No profile yet. Add one" is covered in cluster-profiles.test.tsx.)
    expect(el.querySelector("[data-profile-sample], [data-testid=profile-sample]")).toBeNull()
  })

  it("the choice panel has the mock words: two options, a reason, what happens, who is told", async () => {
    es2Group("ita")
    const el = await open()
    const panel = el.querySelector('[data-overlap-choice]')!
    expect(panel.textContent).toContain("Your choice")
    expect(panel.textContent).toContain("Either choice clears the hold on all three ideas.")
    expect(panel.textContent).toContain("Combine into one idea")
    expect(panel.textContent).toContain("Which idea leads?")
    expect(panel.textContent).toContain("What happens when you confirm")
    expect(panel.textContent).toMatch(/Who is told · \d+ (people|person)/)
    expect(panel.textContent).toContain("Compare the full text")
    expect(text(el)).not.toContain("Consolidate into lead")
    expect(text(el)).not.toContain("Your call")
  })

  it("the ideas table (with Make lead) sits below the choice panel", async () => {
    es2Group("ita")
    const el = await open()
    const choice = el.querySelector('[data-overlap-choice]')!
    const table = el.querySelector('[data-cockpit="ranked-table"]')!
    expect(choice.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect([...el.querySelectorAll("button")].some((b) => b.textContent === "Make lead")).toBe(true)
  })

  it("reviewer: Your review lists five steps and The submission is in the right column", async () => {
    es2Group("ita")
    const el = await open()
    const aside = el.querySelector("aside")!
    expect(aside.textContent).toContain("Your review")
    expect(aside.textContent).toContain("Are these one effort?")
    expect(aside.textContent).toContain("The submission")
    expect(aside.querySelectorAll("ol li").length).toBeGreaterThanOrEqual(4)
  })

  it("leader (no office): same layout, no review steps, no step count in the band", async () => {
    es2Group(undefined)
    const el = await open()
    expect(el.querySelector("aside")).not.toBeNull()
    expect(text(el.querySelector("aside")!)).not.toContain("Your review")
    expect(text(el.querySelector("aside")!)).toContain("The submission")
    expect(el.querySelector('[data-band="eyebrow"]')!.textContent).not.toMatch(/STEP/)
    expect(el.querySelector("h1")!.textContent).toBe("Is this one effort, or three?")
    expect(text(el)).toContain("Your choice")
  })

  it("Compare the full text opens the side-by-side text", async () => {
    es2Group("ita")
    const el = await open()
    const btn = [...el.querySelectorAll('[data-overlap-choice] button')].find((b) => b.textContent === "Compare the full text") as HTMLElement
    await act(async () => { btn.click() })
    expect(document.body.textContent).toContain("Problem")
    expect(document.body.textContent).toContain("Solution")
  })

  it("Combine records a consolidation with a reason and returns to the groups list", async () => {
    es2Group("ita")
    const el = await open()
    const confirm = () => buttonsStartingWith(el, "Combine into one idea").pop()!
    // No reason: refused, nothing sent.
    await act(async () => { confirm().click(); await settle() })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(el.querySelector('[role="alert"]')!.textContent).toMatch(/reason/i)
    setReason(el, "Same problem, same users.")
    await act(async () => { confirm().click(); await settle() })
    const call = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(call.action).toBe("combine")
    expect(call.reason).toBe("Same problem, same users.")
    expect(call.leadId).toBeTruthy()
    expect(push).toHaveBeenCalledWith("/clusters")
  })

  it("a decided group reads as decided: one line, Undo, and Lead / Combined in the table", async () => {
    es2Group("ita")
    const rec = {
      clusterId: paramsId, decision: "consolidated", leadSubmissionId: submissions[0].id,
      decidedBy: "Avery Lang", decidedAt: new Date().toISOString(), reason: "Same problem.",
    }
    submissions = submissions.map((s) => ({ ...s, formData: { ...s.formData, rationalization: rec } as never }))
    const el = await open()
    const intro = el.querySelector('[data-cockpit="cluster-explanation"]')!.textContent!
    expect(intro).toContain("Combined by Avery Lang")
    expect(intro).toContain("Same problem.")
    expect(intro).not.toContain("None of the three ideas can be approved")
    expect(text(el)).not.toContain("Either choice clears the hold")
    expect(text(el)).not.toContain("Lead if consolidated")
    expect(text(el)).toContain("Combined")
    expect([...el.querySelectorAll("button")].some((b) => /Undo/.test(b.textContent ?? ""))).toBe(true)
  })

  it("doc is unchanged: old title, old cards, old buttons, no aside", async () => {
    process.env.NEXT_PUBLIC_TENANT = "doc"
    const el = await flush(render(<ClusterPage />))
    expect(text(el)).toContain("Three use cases, one problem")
    expect(text(el)).toContain("Why these matched")
    expect(text(el)).toContain("Consolidate into lead")
    expect(el.querySelector("aside")).toBeNull()
    expect(el.querySelector("[data-overlap-choice]")).toBeNull()
  })
})
