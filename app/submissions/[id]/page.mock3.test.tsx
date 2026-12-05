// MOCK-3 (#440): the idea record, review steps and decided record match the approved mocks (ES2). Setup copied from page.cockpit.test.tsx.
// RD-5 (issue #206): the reviewer detail page's decided-record redesign —
// header decision block, tabs, "Why it was {approved|rejected}", the Plumb
// agreement sentence, the Governance record tab's summary + compliance grid,
// the rail, and `?tab=` deep-linking. DashboardShell chrome is mocked to a
// passthrough (dashboard-shell.test.tsx already covers the shell itself),
// same pattern as app/clusters/[id]/page.test.tsx.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act, type ReactElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { initialFormData, type FormData } from "@/lib/steps"
import { getTenant } from "@/lib/tenant"
import { BandHost } from "@/components/cockpit/test-utils"
import type { Submission } from "@/lib/submissions"
import { docSeedSubmissions } from "@/lib/seedSubmissionsDoc"

let paramsId = "s1"
let lastReplacedUrl = ""
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: paramsId }),
  useRouter: () => ({ push: () => {}, replace: (url: string) => { lastReplacedUrl = url } }),
  usePathname: () => "/submissions/s1",
}))

type MockSession = { userId: string; email: string; name: string; role: "admin" | "reviewer" | "submitter"; businessUnit?: string; loggedInAt: string } | null
let mockSession: MockSession = {
  userId: "u1",
  email: "avery@doc.gov",
  name: "Avery Lang",
  role: "reviewer",
  businessUnit: "atr",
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

// NL-10: on ES2 the page band is the shell's; stand it in so the record's eyebrow and title can be read.
function BandedShell({ children, breadcrumb }: { children: React.ReactNode; breadcrumb: string }) {
  const inner = (
    <div data-testid="shell" data-breadcrumb={breadcrumb}>
      {children}
    </div>
  )
  return getTenant().features.cockpitLook ? <BandHost>{inner}</BandHost> : inner
}

vi.mock("@/components/dashboard/dashboard-shell", () => ({
  DashboardShell: ({ children, breadcrumb }: { children: React.ReactNode; breadcrumb: string }) => (
    <BandedShell breadcrumb={breadcrumb}>{children}</BandedShell>
  ),
}))

let submissions: Submission[] = []
const patchSubmissionFormData = vi.fn().mockResolvedValue(true)
const setSubmissionStatus = vi.fn().mockResolvedValue(true)
const addSubmissionComment = vi.fn().mockResolvedValue(true)
vi.mock("@/lib/submissions", () => ({
  getSubmissions: () => submissions,
  patchSubmissionFormData: (id: string, patch: Record<string, unknown>) => patchSubmissionFormData(id, patch),
  setSubmissionStatus: (id: string, status: string) => setSubmissionStatus(id, status),
  addSubmissionComment: (id: string, comment: unknown, status?: string) => addSubmissionComment(id, comment, status),
}))

let assistResult = {
  verdict: "Solid, decision-ready submission.",
  strengths: ["Clear problem statement"],
  gaps: [] as string[],
  suggestedDisposition: "reject" as "approve" | "reject" | "request_info",
  draftRequestInfo: "Can you share more detail?",
}
let governanceDraftResult: Record<string, { value: string; rationale: string }> = {}
// F7-4 (#347): a test can hold either call open, or make it fail.
let plumbReadCall: () => Promise<unknown> = () => Promise.resolve({ read: assistResult, savedAt: null, source: "new" })
let draftCall: () => Promise<unknown> = () => Promise.resolve(governanceDraftResult)
vi.mock("@/app/actions", () => ({
  assistReviewer: () => Promise.resolve(assistResult),
  getPlumbRead: () => plumbReadCall(),
  draftGovernanceFields: () => draftCall(),
}))

vi.mock("@/app/systemConnector-actions", () => ({
  pushApprovedSubmission: () => Promise.resolve(),
}))

import SubmissionDetailPage from "./page"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

function submission(overrides: Partial<FormData> & { id: string; submittedAt?: string; status?: string; businessUnit?: string }): Submission {
  const { id, submittedAt, status, businessUnit, ...formOverrides } = overrides
  return {
    id,
    submittedAt: submittedAt || "2026-08-17T09:00:00.000Z",
    status: status || "submitted",
    businessUnit: businessUnit || "atr",
    formData: {
      ...initialFormData,
      submitterOffice: businessUnit || "atr",
      useCaseTitle: "Supplier Past-Performance Risk Scoring Before Award",
      submitterName: "Andre Duval",
      coreProblem: "Award decisions rely on unvetted supplier past performance.",
      proposedSolution: "Risk score from CPARS history and delivery data at solicitation.",
      successMetrics: "Protest rate on awards",
      ...formOverrides,
    } as FormData,
  }
}

beforeEach(() => {
  process.env.NEXT_PUBLIC_TENANT = "doc"
  paramsId = "s1"
  lastReplacedUrl = ""
  window.history.pushState({}, "", "/submissions/s1")
  patchSubmissionFormData.mockClear()
  setSubmissionStatus.mockClear()
  addSubmissionComment.mockClear()
  assistResult = {
    verdict: "Solid, decision-ready submission.",
    strengths: ["Clear problem statement"],
    gaps: [],
    suggestedDisposition: "reject",
    draftRequestInfo: "Can you share more detail?",
  }
  submissions = []
  governanceDraftResult = {}
  mockSession = { userId: "u1", email: "avery@doc.gov", name: "Avery Lang", role: "reviewer", businessUnit: "atr", loggedInAt: new Date(0).toISOString() }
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
    await Promise.resolve()
  })
  return el
}



const REJECTED = {
  bureauSignoff: { bureau: "atr", decision: "rejected", signedOffByName: "Avery Lang", signedOffByEmail: "avery@doc.gov", signedOffAt: "2026-08-18T15:00:00.000Z" },
  comments: [
    { id: "c1", authorName: "Avery Lang", authorRole: "reviewer", body: "Not approved as a duplicate.", createdAt: "2026-08-18T15:05:00.000Z" },
    { id: "c2", authorName: "Andre Duval", authorRole: "submitter", body: "Understood.", createdAt: "2026-08-18T16:05:00.000Z" },
  ],
} as unknown as Partial<FormData>

async function open(tenant: string, sub: Submission, query = "") {
  process.env.NEXT_PUBLIC_TENANT = tenant
  window.history.pushState({}, "", `/submissions/s1${query}`)
  submissions = [sub]
  const el = render(<SubmissionDetailPage />)
  await flush(el)
  await flush(el)
  return el
}

describe("MOCK-3 review step (Review-Decide mock)", () => {
  it("the band reads REVIEW · place · STEP n OF m, with the step question as its title and 'Just submitted' kept", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review", submittedAt: new Date(Date.now() - 3600_000).toISOString() }))
    const band = el.querySelector('[data-cockpit="header-band"]')!
    expect(band.querySelector('[data-band="eyebrow"]')!.textContent).toMatch(/^REVIEW · .+ · STEP \d OF \d · JUST SUBMITTED$/)
    expect(band.querySelector("h1")!.textContent).toMatch(/^(Are these one effort\?|Is this high impact\?)$/)
    expect(band.textContent).not.toContain("Supplier Past-Performance Risk Scoring Before Award")
  })

  it("the header facts keep the risk level and drop status, office, owner and submitted (they are in the submission panel)", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    const labels = Array.from(el.querySelectorAll('[data-cockpit="key-facts"] dt')).map((d) => d.textContent)
    expect(labels).toContain("Risk level")
    for (const gone of ["Status", "Office", "Owner", "Submitted"]) expect(labels).not.toContain(gone)
  })

  it("the step question is not repeated in the body, and the rail uses the question words", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    const titles = Array.from(el.querySelectorAll('[data-cockpit="section-title"] h2')).map((h) => h.textContent)
    expect(titles).not.toContain("Is this high impact?")
    expect(titles).not.toContain("Are these one effort?")
    const rail = el.querySelector('section[aria-label="Your review"]')!
    const names = Array.from(rail.querySelectorAll("li button")).map((b) => b.firstElementChild!.nextElementSibling!.textContent)
    expect(names).toEqual(["Is this high impact?", "Does the risk profile hold?", "Are the inventory fields right?", "Decide"])
  })

  it("the rail's marks are filled dark when done, amber when current, empty when to do, and carry no visible state word", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    const marks = Array.from(el.querySelectorAll('section[aria-label="Your review"] [data-step-state]'))
    expect(marks.length).toBeGreaterThanOrEqual(4)
    expect(marks.filter((m) => m.getAttribute("data-step-state") === "current")).toHaveLength(1)
    for (const w of Array.from(el.querySelectorAll('section[aria-label="Your review"] [data-step-word]'))) expect(w.className).toContain("sr-only")
  })

  it("the submission panel lists problem, who uses it and data in a grid, and the status tag", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    const panel = el.querySelector("#review-submission")!
    expect(panel.querySelector("dl")!.className).toContain("grid")
    expect(panel.textContent).toContain("In review")
    expect(panel.textContent).toContain("Read the full submission")
  })
})

describe("MOCK-3 decided record (Decided-Record mock)", () => {
  const rejected = () => submission({ id: "s1", status: "rejected", ...REJECTED })

  it("the decision panel has a red-tinted verdict panel, the word 'Not approved', who, date, and the lock (FIX-41)", async () => {
    const el = await open("es2", rejected())
    const block = el.querySelector('[data-cockpit="decision-block"]')!
    expect(block.querySelector('[data-cockpit="decision-lead"]')?.getAttribute("data-tone")).toBe("rejected")
    expect(block.getAttribute("data-decision")).toBe("rejected")
    expect(block.textContent).toContain("The decision")
    expect(block.textContent).toContain("Not approved")
    expect(block.textContent).not.toContain("Rejected")
    const labels = Array.from(block.querySelectorAll("dt")).map((d) => d.textContent)
    expect(labels).toEqual(expect.arrayContaining(["Decided by", "Date"]))
    expect(block.querySelector('[data-cockpit="section-title"]')).toBeNull()
  })

  it("the tabs read The decision, Review record, Conversation", async () => {
    const el = await open("es2", rejected())
    expect(Array.from(el.querySelectorAll('[role="tab"]')).map((t) => t.textContent)).toEqual(["The decision", "Review record", "Conversation"])
  })

  it("the reason panel says 'Why it was not approved'; Plumb's read and the conversation are titled as in the mock", async () => {
    const el = await open("es2", rejected())
    expect(el.textContent).toContain("Why it was not approved")
    expect(el.textContent).not.toContain("Why it was rejected")
    const titles = Array.from(el.querySelectorAll('[data-cockpit="section-title"] h2')).map((h) => h.textContent)
    expect(titles).toContain("Conversation with the submitter")
    expect(el.textContent).toContain("1 message")
  })

  it("doc keeps 'Why it was rejected' and its own tabs", async () => {
    const el = await open("doc", rejected())
    expect(el.textContent).toContain("Why it was rejected")
    expect(Array.from(el.querySelectorAll('[role="tab"]')).map((t) => t.textContent?.split("(")[0].trim())).toEqual(["The decision", "Governance record", "Conversation"])
    expect(el.querySelector('[data-cockpit]')).toBeNull()
  })
})

describe("FIX-31 cleared record order (ES2)", () => {
  const cleared = () => submission({
    id: "s1", status: "approved",
    bureauSignoff: { bureau: "atr", decision: "approved", signedOffByName: "Avery Lang", signedOffByEmail: "avery@doc.gov", signedOffAt: "2026-08-18T15:00:00.000Z" },
    nextStep: {
      track: "build_in_house", owner: null, milestone: null, revisitOn: null, reason: "", stepsDone: [], blocked: null,
      decidedBy: { name: "Avery Lang", email: "avery@doc.gov" }, decidedAt: "2026-08-19T15:00:00.000Z", updatedAt: "2026-08-19T15:00:00.000Z", suggested: null,
      history: [{ at: "2026-08-19T15:00:00.000Z", from: null, to: "build_in_house", by: { name: "Avery Lang", email: "avery@doc.gov" }, reason: "" }],
    },
  } as unknown as Partial<FormData> & { id: string })

  it("the next step panel comes before the decision panel", async () => {
    const el = await open("es2", cleared())
    const next = el.querySelector('[data-testid="next-step-panel"]')!
    const decision = el.querySelector('[data-cockpit="decision-block"]')!
    expect(next).not.toBeNull()
    expect(decision).not.toBeNull()
    expect(next.compareDocumentPosition(decision) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe("FIX-46: an executive opening an idea in review reads it, and does not land in the reviewer's form", () => {
  it("Avery (admin, whole enterprise) gets the idea's own title, no step screen and no answers to give", async () => {
    mockSession = { userId: "u9", email: "avery.lang@es2.demo", name: "Avery Lang", role: "admin", loggedInAt: new Date(0).toISOString() }
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    const band = el.querySelector('[data-cockpit="header-band"]')!
    expect(band.querySelector('[data-band="eyebrow"]')!.textContent).not.toMatch(/STEP \d OF \d/)
    expect(band.querySelector("h1")!.textContent).not.toMatch(/\?$/)
    expect(Array.from(el.querySelectorAll("button")).some((b) => /^Save and go to step/.test(b.textContent || ""))).toBe(false)
    expect(el.querySelectorAll('input[type="radio"]').length).toBe(0)
  })
  it("a reviewer still gets the step screen", async () => {
    const el = await open("es2", submission({ id: "s1", status: "in_review" }))
    expect(el.querySelector('[data-cockpit="header-band"] [data-band="eyebrow"]')!.textContent).toMatch(/STEP \d OF \d/)
  })
})
