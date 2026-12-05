// FIX-27 (ES2): the groups page a decision returns to, with the decided group marked.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest"
import { act } from "react"
import { render } from "@/components/cockpit/test-utils"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { clusterDuplicates, buildRationalizationPatch } from "@/lib/rationalization"
import type { Submission } from "@/lib/submissions"

const replace = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: (...a: unknown[]) => replace(...a) }), usePathname: () => "/clusters" }))
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
const session = { userId: "u1", email: "avery@es2.demo", name: "Avery", role: "admin", loggedInAt: new Date(0).toISOString() }
vi.mock("@/lib/auth", () => ({
  ensureSeeded: () => {},
  getSession: () => session,
  hasAdminAccess: () => true,
}))
vi.mock("@/components/data-provider", () => ({
  DataProvider: ({ children }: { children: React.ReactNode }) => children,
  useDataProvider: () => ({ loaded: true, refetchSubmissions: () => Promise.resolve() }),
}))
vi.mock("@/components/dashboard/dashboard-shell", () => ({
  DashboardShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
let submissions: Submission[] = []
vi.mock("@/lib/submissions", () => ({ getSubmissions: () => submissions }))

import GroupsPage from "./page"

describe("/clusters (FIX-27)", () => {
  const prev = process.env.NEXT_PUBLIC_TENANT
  beforeEach(() => {
    replace.mockClear()
    submissions = es2SeedSubmissions
  })
  afterEach(() => {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
    else process.env.NEXT_PUBLIC_TENANT = prev
  })

  it("ES2: lists every group with a Decide link to its screen", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const c = render(<GroupsPage />)
    await act(async () => {})
    const ids = clusterDuplicates(es2SeedSubmissions).map((g) => g.id)
    expect(c.textContent).toContain(`${ids.length} overlap groups`)
    const hrefs = [...c.querySelectorAll("a")].map((a) => a.getAttribute("href"))
    for (const id of ids) expect(hrefs).toContain(`/clusters/${id}`)
    expect([...c.querySelectorAll("a")].filter((a) => a.textContent === "Decide")).toHaveLength(ids.length)
  })

  it("ES2: a decided group is marked Decided and the others still say Decide", async () => {
    process.env.NEXT_PUBLIC_TENANT = "es2"
    const groups = clusterDuplicates(es2SeedSubmissions)
    const patch = buildRationalizationPatch(groups[0], "keep_separate", { decidedBy: "Avery", decidedAt: "2026-12-04T13:00:00.000Z" })
    submissions = es2SeedSubmissions.map((m) => (groups[0].memberIds.includes(m.id) ? { ...m, formData: { ...m.formData, ...patch } } : m))
    const c = render(<GroupsPage />)
    await act(async () => {})
    const row = (id: string) => c.querySelector(`a[href="/clusters/${id}"]`)!.closest("tr")!
    expect(row(groups[0].id).textContent).toContain("Decided")
    expect(row(groups[0].id).textContent).not.toContain("Decide" + "Open")
    for (const g of groups.slice(1)) expect(row(g.id).textContent).not.toContain("Decided")
  })

  it("doc sends the visitor home and shows no list", async () => {
    process.env.NEXT_PUBLIC_TENANT = "doc"
    const c = render(<GroupsPage />)
    await act(async () => {})
    expect(replace).toHaveBeenCalledWith("/home")
    expect(c.textContent).toBe("")
  })
})
