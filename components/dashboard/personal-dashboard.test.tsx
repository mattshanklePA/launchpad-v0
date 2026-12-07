// FIX-54: Continue on My work, ES2 only, behind features.serverDraftResume.
import { describe, it, expect, vi, beforeEach } from "vitest"
import { act } from "react"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { DRAFT_FORM_KEY_BASE, DRAFT_STEP_KEY_BASE, scopedDraftKey } from "@/lib/draftStorage"
import type { Submission } from "@/lib/submissions"

const state = vi.hoisted(() => ({
  tenant: null as unknown as typeof import("@/lib/tenant/es2").es2,
  email: "dana.whitfield@es2.demo",
  userId: "user-dana",
  submissions: [] as unknown[],
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...rest }: any) => (
    <a href={href} onClick={(e) => { e.preventDefault(); onClick?.(e) }} {...rest}>{children}</a>
  ),
}))
vi.mock("@/components/data-provider", () => ({ useDataProvider: () => ({ loaded: true }) }))
vi.mock("@/lib/submissions", async (orig) => ({ ...(await orig<object>()), getSubmissions: () => state.submissions as Submission[] }))
vi.mock("@/lib/auth", () => ({
  getSession: () => ({ userId: state.userId, email: state.email, name: "x", role: "submitter", loggedInAt: "" }),
}))
vi.mock("@/lib/tenant", async (orig) => {
  const real = await orig<typeof import("@/lib/tenant")>()
  return { ...real, getTenant: () => state.tenant ?? real.getTenant() }
})
vi.mock("@/components/dashboard/dashboard-shell", () => ({ DashboardShell: ({ children }: any) => <div>{children}</div> }))
vi.mock("@/lib/dashboard/scope", () => ({
  getDashboardScope: () => ({ level: "personal" }),
  getHierarchy: () => ({ bureaus: [] }),
}))

import { PersonalDashboard } from "./personal-dashboard"

const draft = es2SeedSubmissions.find((s) => s.id === "es2-atr-guidance-briefs-draft")!
const sent = es2SeedSubmissions.find((s) => s.id === "es2-acws-clause-recommendation")!
const links = (el: HTMLElement) => Array.from(el.querySelectorAll('[data-testid="continue-draft"]')) as HTMLAnchorElement[]

beforeEach(() => {
  localStorage.clear()
  state.tenant = es2
  state.email = "dana.whitfield@es2.demo"
  state.userId = "user-dana"
  state.submissions = [draft, sent] as unknown[]
})

describe("My work: Continue on a draft", () => {
  it("shows the draft with Continue for Dana, and only that one", () => {
    const el = render(<PersonalDashboard />)
    expect(el.textContent).toContain("AI-Drafted Briefs for New Guidance")
    expect(el.textContent).toContain("Draft")
    const found = links(el)
    expect(found).toHaveLength(1)
    expect(found[0].textContent).toBe("Continue")
    expect(found[0].getAttribute("href")).toBe("/submit?resume=1")
  })

  it("shows no Continue to anyone else", () => {
    state.email = "alan.brooks@es2.demo"
    expect(links(render(<PersonalDashboard />))).toHaveLength(0)
  })

  it("shows no Continue with the switch off, or on another site", () => {
    state.tenant = { ...es2, features: { ...es2.features, serverDraftResume: false } }
    expect(links(render(<PersonalDashboard />))).toHaveLength(0)
    state.tenant = doc as unknown as typeof es2
    expect(links(render(<PersonalDashboard />))).toHaveLength(0)
  })

  it("with the switch off the page reads exactly as before: no Continue word and the same rows", () => {
    state.tenant = { ...es2, features: { ...es2.features, serverDraftResume: false } }
    const off = render(<PersonalDashboard />).innerHTML
    state.tenant = { ...es2, features: Object.fromEntries(Object.entries(es2.features).filter(([k]) => k !== "serverDraftResume")) }
    const missing = render(<PersonalDashboard />).innerHTML
    expect(missing).toBe(off)
    expect(off).not.toContain("Continue")
    expect(off).not.toContain("continue-draft")
  })

  it("pressing Continue writes the scoped draft keys, with the record's id and the last step", async () => {
    localStorage.setItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"), JSON.stringify({ useCaseTitle: "A new idea" }))
    const el = render(<PersonalDashboard />)
    await act(async () => {
      links(el)[0].click()
    })
    const form = JSON.parse(localStorage.getItem(scopedDraftKey(DRAFT_FORM_KEY_BASE, "user-dana"))!)
    expect(form.draftId).toBe("es2-atr-guidance-briefs-draft")
    expect(form.useCaseTitle).toBe("AI-Drafted Briefs for New Guidance")
    expect(localStorage.getItem(scopedDraftKey(DRAFT_STEP_KEY_BASE, "user-dana"))).toBe("6")
  })
})
