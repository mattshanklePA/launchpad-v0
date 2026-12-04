import { describe, it, expect, vi } from "vitest"
import type { Submission } from "@/lib/submissions"
import { runCombine, type CombineIO, type CombineRequest } from "@/lib/combineServer"
import { es2CpeSeedSubmissions } from "@/lib/seedSubmissionsEs2Cpe"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import { clusterDuplicates } from "@/lib/rationalization"
import { getStatus } from "@/lib/reviewWorkflow"
import { es2 } from "@/lib/tenant/es2"
import { uspto } from "@/lib/tenant/uspto"
import { doc } from "@/lib/tenant/doc"
import { dow } from "@/lib/tenant/dow"
import type { TeamUser } from "@/lib/combine"

void es2CpeSeedSubmissions
const avery = { name: "Avery Lang", email: "avery.lang@es2.demo", role: "admin" }

function world(seed: Submission[] = es2SeedSubmissions) {
  const store = new Map<string, Submission>(seed.map((s) => [s.id, JSON.parse(JSON.stringify(s)) as Submission]))
  const updates: any[] = []
  const sent: string[] = []
  const users: TeamUser[] = [
    ...new Set(seed.map((s) => (s.formData as any).submitterOffice as string)),
  ].map((u) => ({ email: `rev-${u}@es2.demo`, name: `Reviewer ${u}`, role: "reviewer", businessUnit: u }))
  let n = 0
  const io: CombineIO = {
    loadSubmissions: async () => [...store.values()],
    loadUsers: async () => users,
    save: async (id, submittedAt, patch) => {
      const cur = store.get(id)
      const merged: Record<string, unknown> = { ...(cur?.formData ?? {}), ...patch }
      for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
      const status = (merged.reviewStatus as string) || "submitted"
      store.set(id, { id, submittedAt: cur?.submittedAt ?? submittedAt, formData: merged as any, status })
    },
    remove: async (id) => void store.delete(id),
    addUpdates: async (rows) => void updates.push(...rows),
    getNotifier: () => ({ send: async (m) => void sent.push(m) }),
    inScope: () => true,
    now: () => new Date("2026-12-04T15:00:00Z"),
    newId: () => `combined-${++n}`,
  }
  return { store, updates, sent, io, users }
}

const threeGroup = () => {
  const clusters = clusterDuplicates(es2SeedSubmissions, es2)
  return clusters.find((c) => c.memberIds.includes("es2-bts-supplier-risk-scoring"))!
}
const combineReq = (over: Partial<CombineRequest> = {}): CombineRequest => ({
  action: "combine", clusterId: threeGroup().id, leadId: "es2-bts-supplier-risk-scoring", title: "Shared scoring", reason: "Same problem", ...over,
})

describe("runCombine", () => {
  it("combines the three-member group: one combined idea, three members Combined", async () => {
    const w = world()
    const g = threeGroup()
    expect(g.memberIds).toHaveLength(3)
    const r = await runCombine(combineReq(), avery, w.io, es2)
    expect(r.ok).toBe(true)
    const combined = w.store.get((r as any).combinedId)!
    expect((combined.formData as any).useCaseTitle).toBe("Shared scoring")
    expect((combined.formData as any).submitterOffice).toBe((w.store.get("es2-bts-supplier-risk-scoring")!.formData as any).submitterOffice)
    for (const id of g.memberIds) {
      expect(getStatus(w.store.get(id)!)).toBe("combined")
      expect((w.store.get(id)!.formData as any).combinedInto.combinedId).toBe(combined.id)
    }
    expect(w.updates.length).toBeGreaterThan(0)
    expect(w.updates.map((u) => u.email)).not.toContain(avery.email)
    expect(w.sent.length).toBe(w.updates.length)
  })

  it("refuses an empty reason for both choices", async () => {
    const w = world()
    for (const action of ["combine", "keep_separate"] as const) {
      const r = await runCombine(combineReq({ action, reason: "  " }), avery, w.io, es2)
      expect(r.ok).toBe(false)
      expect((r as any).status).toBe(422)
    }
    expect([...w.store.values()].some((s) => getStatus(s) === "combined")).toBe(false)
  })

  it("keep separate gives each member a Linked ideas panel naming the other two", async () => {
    const w = world()
    const g = threeGroup()
    const r = await runCombine(combineReq({ action: "keep_separate" }), avery, w.io, es2)
    expect(r.ok).toBe(true)
    for (const id of g.memberIds) {
      const fd = w.store.get(id)!.formData as any
      expect(fd.linkedIdeas.others).toHaveLength(2)
      expect(fd.rationalization.decision).toBe("keep_separate")
    }
  })

  it("a notifier that throws does not stop the decision", async () => {
    const w = world()
    w.io.getNotifier = () => ({ send: async () => { throw new Error("channel down") } })
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const r = await runCombine(combineReq(), avery, w.io, es2)
    err.mockRestore()
    expect(r.ok).toBe(true)
    expect(getStatus(w.store.get(threeGroup().memberIds[0])!)).toBe("combined")
  })

  it("a missing channel (getNotifier throws) does not stop the decision either", async () => {
    const w = world()
    w.io.getNotifier = () => { throw new Error("no channel") }
    const err = vi.spyOn(console, "error").mockImplementation(() => {})
    const r = await runCombine(combineReq({ action: "keep_separate" }), avery, w.io, es2)
    err.mockRestore()
    expect(r.ok).toBe(true)
  })

  it("undo restores the members and removes the combined idea, and tells the same people", async () => {
    const w = world()
    const g = threeGroup()
    const before = g.memberIds.map((id) => getStatus(w.store.get(id)!))
    const r = await runCombine(combineReq(), avery, w.io, es2)
    const combinedId = (r as any).combinedId
    const toldFirst = w.updates.map((u) => u.email).sort()
    w.updates.length = 0
    const u = await runCombine({ action: "undo", clusterId: g.id }, avery, w.io, es2)
    expect(u.ok).toBe(true)
    expect(w.store.has(combinedId)).toBe(false)
    expect(g.memberIds.map((id) => getStatus(w.store.get(id)!))).toEqual(before)
    expect(w.store.get(g.memberIds[0])!.formData as any).not.toHaveProperty("combinedInto")
    expect(w.updates.map((x) => x.email).sort()).toEqual(toldFirst)
    expect(w.updates.every((x) => x.kind === "undone_combine")).toBe(true)
  })

  it("only the decision maker can undo a combine, and only the same day", async () => {
    const w = world()
    await runCombine(combineReq(), avery, w.io, es2)
    const other = await runCombine({ action: "undo", clusterId: threeGroup().id }, { ...avery, email: "x@es2.demo" }, w.io, es2)
    expect((other as any).status).toBe(403)
    w.io.now = () => new Date("2026-12-05T15:00:00Z")
    const late = await runCombine({ action: "undo", clusterId: threeGroup().id }, avery, w.io, es2)
    expect((late as any).status).toBe(409)
  })

  it("is not available on uspto, doc or dow", async () => {
    for (const t of [uspto, doc, dow]) {
      const w = world()
      const r = await runCombine(combineReq(), avery, w.io, t)
      expect(r.ok).toBe(false)
      expect((r as any).status).toBe(404)
      expect(w.updates).toHaveLength(0)
    }
  })
})

describe("counted once", () => {
  it("the report total drops by two when a three-member group is combined (one combined idea replaces three)", async () => {
    const { buildPortfolioReport } = await import("@/lib/portfolioReport")
    const w = world()
    const before = buildPortfolioReport([...w.store.values()], es2, Date.parse("2026-12-04T15:00:00Z"))
    const r = await runCombine(combineReq(), avery, w.io, es2)
    expect(r.ok).toBe(true)
    const after = buildPortfolioReport([...w.store.values()], es2, Date.parse("2026-12-04T15:00:00Z"))
    expect(after.ideas.length).toBe(before.ideas.length - 2)
    expect(after.ideas.some((i) => i.title === "Shared scoring")).toBe(true)
  })
})
