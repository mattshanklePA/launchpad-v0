// FIX-35 (ES2): combine follow-ups. One test per issue item, on a three-idea and a two-idea group.
import { act } from "react"
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import type { Submission } from "@/lib/submissions"
import type { FormData } from "@/lib/steps"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { doc } from "@/lib/tenant/doc"
import { planCombine, planKeepSeparate, type TeamUser } from "@/lib/combine"
import { OverlapChoice } from "@/components/clusters/overlap-choice"
import { LinkedIdeasPanel } from "@/components/submissions/combined-panels"
import { ReviewStepList } from "@/components/submissions/review-step-list"
import { SimilarWorkAtIntake } from "@/components/submissions/similar-work-at-intake"
import { ClusterProfiles } from "@/components/clusters/cluster-profiles"
import { CockpitDrilldownTable } from "@/components/dashboard/kpi-card"
import { drilldownHeading, type KpiDrilldownEntry } from "@/components/dashboard/kpi-card-data"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"

vi.mock("@/lib/auth", () => ({ getSession: () => ({ email: "avery@es2.demo", name: "Avery", role: "admin" }) }))
vi.mock("@/lib/dataCache", () => ({ getCachedUsers: () => [] }))
vi.mock("@/lib/combineClient", () => ({ sendCombine: async () => ({ told: [] }) }))
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }))
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}))

const prev = process.env.NEXT_PUBLIC_TENANT
beforeEach(() => { process.env.NEXT_PUBLIC_TENANT = "es2" })
afterEach(() => {
  if (prev === undefined) delete process.env.NEXT_PUBLIC_TENANT
  else process.env.NEXT_PUBLIC_TENANT = prev
})

// No data note on any idea: the data line must come from the program profile, as the group page shows.
const mk = (id: string, office: string, who: string, sub = ""): Submission => ({
  id,
  submittedAt: "2026-10-01T10:00:00Z",
  status: "in_review",
  formData: {
    useCaseTitle: `Idea ${id}`,
    submitterName: who,
    submitterEmail: `${who.toLowerCase()}@es2.demo`,
    submitterOffice: office,
    submitterSubOffice: sub,
    reviewStatus: "in_review",
    coreProblem: `Problem of ${id}`,
    targetUserSummary: `Users of ${id}`,
    userValueSummary: `Benefit of ${id}`,
  } as unknown as FormData,
})
const bts = mk("a", "bts", "Andre")
const atr = mk("b", "atr", "Lena", "digitalmarket")
const logfin = mk("c", "logfin", "Victor")
const groups = { three: [bts, atr, logfin], two: [bts, atr] }
const users: TeamUser[] = [{ email: "avery@es2.demo", name: "Avery", role: "admin" }]
const base = (members: Submission[]) => ({
  cluster: { id: "a", memberIds: members.map((m) => m.id), bureaus: [], maxSimilarity: 0.8 },
  members, users, decidedBy: "Avery", decidedByEmail: "avery@es2.demo", decidedAt: "2026-12-04T14:00:00Z", reason: "Same problem",
})

describe.each(Object.entries(groups))("%s-idea group", (name, members) => {
  const n = members.length
  const combined = planCombine({ ...base(members), leadId: "a", title: "One idea", combinedId: "combined-1", tenant: es2 })
  const cfd = combined.combined.formData as Record<string, any>

  it("1: the right-hand The submission panel shows the combined lines, not Not yet set", () => {
    const sub = { id: "combined-1", submittedAt: "2026-12-04T14:00:00Z", status: "in_review", formData: cfd } as unknown as Submission
    const el = render(<ReviewStepList steps={[]} currentStepKey="disposition" onNavigateStep={() => {}} tenant={es2} submission={sub} status="in_review" />)
    expect(el.textContent).not.toContain("Not yet set")
    expect(el.textContent).toContain("Problem of a")
    expect(el.textContent).toContain("Users of a")
    expect(el.textContent).toContain("Supplier and contract records")
    expect(el.textContent).toContain(`+ ${n - 1} more ${n - 1 === 1 ? "office" : "offices"}`)
  })

  it("2: the Data lines are carried across, each marked with its office", () => {
    const data = cfd.combinedLines.data as { officeId: string; text: string }[]
    expect(data).toHaveLength(n)
    expect(data.map((d) => d.officeId)).toEqual(["bts", "atr", "logfin"].slice(0, n))
    expect(data[0].text).toBe("Supplier and contract records")
    expect(data[1].text).toBe("Vendor catalog and offer records")
    if (n === 3) expect(data[2].text).toBe("Financial and supply transactions")
  })

  it("3: wording reads right for the group size", () => {
    const el = render(<OverlapChoice cluster={base(members).cluster} members={members} decision={undefined} leadId="a" onSelectLead={() => {}} onDecided={() => {}} />)
    const t0 = el.textContent!
    const keep = [...el.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Keep separate and link"))!
    act(() => keep.click())
    const t = el.textContent!
    expect(t0).not.toMatch(/all two|all 2|other 1\b|the other one/)
    expect(t).not.toMatch(/all two|all 2|other 1\b|the other one/)
    if (n === 2) {
      expect(t).toContain("Either choice clears the hold on both ideas.")
      expect(t).toContain("Each record shows the other idea.")
      expect(t).toContain("The hold on approval lifts for both ideas.")
      expect(t).toContain("naming the other idea")
    } else {
      expect(t).toContain("Either choice clears the hold on all three ideas.")
      expect(t).toContain("Each record shows the other two.")
      expect(t).toContain("The hold on approval lifts for all three.")
    }
    const sep = planKeepSeparate(base(members))
    const sub = { id: "a", submittedAt: "x", status: "in_review", formData: { ...bts.formData, ...sep.memberPatches.a } } as unknown as Submission
    const lp = render(<LinkedIdeasPanel sub={sub} />).textContent!
    expect(lp).toContain(n === 2 ? "Shown on both records" : "Shown on all 3 records")
  })

  it("5: a kept-separate record says it was flagged with the others", () => {
    const sep = planKeepSeparate(base(members))
    const el = render(<SimilarWorkAtIntake formData={{ ...bts.formData, ...sep.memberPatches.a }} tenant={es2} />)
    expect(el.textContent).not.toContain("No similar work was flagged at intake")
    expect(el.textContent).toContain(`Flagged with ${n - 1} other ${n - 1 === 1 ? "idea" : "ideas"}; kept separate on 4 Dec`)
  })

  it("5: a record in no group still says nothing was flagged", () => {
    expect(render(<SimilarWorkAtIntake formData={bts.formData} tenant={es2} />).textContent).toContain("No similar work was flagged at intake")
  })
})

describe("4: the groups list after keep separate", () => {
  const entry = (id: string, decided: boolean): KpiDrilldownEntry =>
    ({ id, title: `Group ${id}`, bureauLabel: "BTS / AT&R", stage: "Submitted", cardField: decided ? "Decided" : "Pending overlap decision", memberIds: ["x", "y"] }) as unknown as KpiDrilldownEntry

  it("heads the list with the groups still waiting", () => {
    expect(drilldownHeading([entry("1", true), entry("2", false)])).toBe("1 overlap group waiting")
    expect(drilldownHeading([entry("1", true), entry("2", false), entry("3", false)])).toBe("2 overlap groups waiting")
    expect(drilldownHeading([entry("1", true)])).toBe("0 overlap groups waiting")
  })

  it("lists decided groups under the waiting ones with one stage tag each", () => {
    const el = render(<CockpitDrilldownTable items={[entry("1", true), entry("2", false)]} groupsOnly />)
    const rows = [...el.querySelectorAll("tbody tr")]
    expect(rows[0].textContent).toContain("Group 2")
    expect(rows[1].getAttribute("data-decided-heading")).toBe("")
    const decided = rows[2]
    expect(decided.textContent).toContain("Group 1")
    expect(decided.textContent).toContain("Decided")
    expect(decided.textContent).not.toContain("Submitted")
  })
})

describe("6: an office with no profile", () => {
  it("says No profile yet once per column, in both group sizes", () => {
    const get = (id: string) => es2SeedSubmissions.find((s) => s.id === id)!
    for (const ids of [["es2-bts-support-request-routing", "es2-cerp-support-request-routing"]]) {
      const el = render(<ClusterProfiles members={ids.map(get)} tenant={es2} />)
      expect(el.textContent!.match(/No profile yet/g)).toHaveLength(1)
      expect(el.textContent).not.toContain("–")
    }
  })
})

describe("tenant parity", () => {
  it("doc: no similar-work or profile output changes", () => {
    expect(render(<SimilarWorkAtIntake formData={bts.formData} tenant={doc} />).textContent).toBe("")
    expect(render(<ClusterProfiles members={groups.two} tenant={doc} />).textContent).toBe("")
  })
})
