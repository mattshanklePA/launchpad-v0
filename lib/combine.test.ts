import { describe, it, expect } from "vitest"
import type { Submission } from "@/lib/submissions"
import {
  planCombine,
  planKeepSeparate,
  planUndo,
  whoIsTold,
  checkReason,
  canUndoToday,
  isCombinedMember,
  isCombinedIdea,
  withoutCombinedMembers,
  type TeamUser,
} from "@/lib/combine"
import { getStatus } from "@/lib/reviewWorkflow"

const mkSub = (id: string, office: string, who: string, extra: Record<string, unknown> = {}, status = "in_review"): Submission => ({
  id,
  submittedAt: `2026-10-0${id.length}T10:00:00Z`,
  status,
  formData: {
    useCaseTitle: `Idea ${id}`,
    submitterName: who,
    submitterEmail: `${who.toLowerCase()}@es2.demo`,
    submitterOffice: office,
    reviewStatus: status,
    coreProblem: `Problem of ${id}`,
    targetUserSummary: `Users of ${id}`,
    trainingDataDescription: `Data of ${id}`,
    userValueSummary: `Benefit of ${id}`,
    impactedUsersCount: "50_500",
    ...extra,
  } as unknown as Submission["formData"],
})

const users: TeamUser[] = [
  { email: "jordan@es2.demo", name: "Jordan", role: "reviewer", businessUnit: "bts" },
  { email: "alan@es2.demo", name: "Alan", role: "reviewer", businessUnit: "atr" },
  { email: "logfin@es2.demo", name: "Log Fin", role: "reviewer", businessUnit: "logfin" },
  { email: "avery@es2.demo", name: "Avery", role: "admin" },
]
const a = mkSub("a", "bts", "Andre", { highImpact: "no", rmfProfileReview: { x: 1 } })
const b = mkSub("bb", "atr", "Lena", {}, "submitted")
const c = mkSub("ccc", "logfin", "Victor")
const group = [a, b, c]
const cluster = { id: "a", memberIds: ["a", "bb", "ccc"], bureaus: ["atr", "bts", "logfin"], maxSimilarity: 0.8 }
const base = { cluster, members: group, users, decidedBy: "Avery", decidedByEmail: "avery@es2.demo", decidedAt: "2026-12-04T14:00:00Z", reason: "Same problem" }

describe("checkReason", () => {
  it("refuses empty or blank", () => {
    expect(checkReason("")).toMatch(/reason/i)
    expect(checkReason("   ")).toMatch(/reason/i)
    expect(checkReason("Same users")).toBeNull()
  })
})

describe("planCombine", () => {
  const plan = planCombine({ ...base, leadId: "a", title: "Shared scoring", combinedId: "combined-1" })
  it("creates one combined idea owned by the lead's office and submitter", () => {
    const fd = plan.combined.formData as Record<string, any>
    expect(plan.combined.id).toBe("combined-1")
    expect(fd.useCaseTitle).toBe("Shared scoring")
    expect(fd.submitterOffice).toBe("bts")
    expect(fd.submitterEmail).toBe("andre@es2.demo")
    expect(fd.alsoFor).toEqual(["atr", "logfin"])
    expect(fd.reviewStatus).toBe("in_review")
    expect(fd.assignedReviewerEmail).toBe("jordan@es2.demo")
    expect(fd.combinedFrom.members).toHaveLength(3)
    expect(fd.combinedFrom.reason).toBe("Same problem")
  })
  it("has three marked lines per field, lead first", () => {
    const lines = (plan.combined.formData as Record<string, any>).combinedLines
    for (const k of ["problem", "users", "data", "benefits"]) {
      expect(lines[k]).toHaveLength(3)
      expect(lines[k][0].officeId).toBe("bts")
    }
    expect(lines.problem[1].text).toBe("Problem of bb")
  })
  it("copies the lead's review answers as drafts, answering nothing", () => {
    const fd = plan.combined.formData as Record<string, any>
    expect(fd.draftFromLead.highImpact).toBe("no")
    expect(fd.highImpact).toBeUndefined()
    expect(fd.rationalization).toBeUndefined()
  })
  it("marks the three members Combined with the link, and closes their review", () => {
    for (const id of ["a", "bb", "ccc"]) {
      const p = plan.memberPatches[id] as Record<string, any>
      expect(p.reviewStatus).toBe("combined")
      expect(p.combinedInto.combinedId).toBe("combined-1")
      expect(p.combinedInto.reason).toBe("Same problem")
      expect(p.combinedInto.previousStatus).toBeDefined()
      expect(p.rationalization.decision).toBe("consolidated")
    }
    expect((plan.memberPatches.bb as Record<string, any>).combinedInto.previousStatus).toBe("submitted")
  })
  it("tells each person once, never the decision maker", () => {
    const emails = plan.told.map((t) => t.email)
    expect(new Set(emails).size).toBe(emails.length)
    expect(emails.sort()).toEqual(["alan@es2.demo", "andre@es2.demo", "jordan@es2.demo", "lena@es2.demo", "logfin@es2.demo", "victor@es2.demo"])
    expect(emails).not.toContain("avery@es2.demo")
  })
})

describe("whoIsTold", () => {
  it("three submitters + three reviewers + lead reviewer = six people on combine (lead reviewer is the BTS reviewer, who is also a member reviewer)", () => {
    const told = whoIsTold({ members: group, users, decision: "consolidated", leadId: "a", decidedByEmail: "avery@es2.demo" })
    expect(told).toHaveLength(6)
    expect(told.find((t) => t.email === "jordan@es2.demo")!.why).toMatch(/now reviews the combined idea/)
  })
  it("uses the assigned reviewer before the office's reviewers", () => {
    const m = mkSub("z", "atr", "Zed", { assignedReviewerEmail: "alan@es2.demo", assignedReviewerName: "Alan" })
    const told = whoIsTold({ members: [m, a], users, decision: "keep_separate", leadId: undefined, decidedByEmail: "x" })
    expect(told.map((t) => t.email)).toContain("alan@es2.demo")
  })
  it("tells a next-step owner", () => {
    const m = mkSub("n", "atr", "Nia", { nextStep: { owner: { name: "Olga", email: "olga@es2.demo" } } })
    const told = whoIsTold({ members: [m, a], users, decision: "keep_separate", decidedByEmail: "x" })
    expect(told.find((t) => t.email === "olga@es2.demo")).toBeTruthy()
  })
  it("never tells the decision maker even when they sent an idea", () => {
    const m = mkSub("q", "atr", "Avery")
    const told = whoIsTold({ members: [m, a], users, decision: "keep_separate", decidedByEmail: "avery@es2.demo" })
    expect(told.map((t) => t.email)).not.toContain("avery@es2.demo")
  })
})

describe("planKeepSeparate", () => {
  const plan = planKeepSeparate({ ...base })
  it("gives each member a Linked ideas panel naming the other two", () => {
    for (const id of ["a", "bb", "ccc"]) {
      const p = plan.memberPatches[id] as Record<string, any>
      expect(p.linkedIdeas.others).toHaveLength(2)
      expect(p.linkedIdeas.others.map((o: any) => o.id)).not.toContain(id)
      expect(p.linkedIdeas.reason).toBe("Same problem")
      expect(p.rationalization.decision).toBe("keep_separate")
      expect(p.reviewStatus).toBeUndefined()
    }
  })
})

describe("planUndo", () => {
  it("restores each member's earlier status and clears the combine keys", () => {
    const plan = planCombine({ ...base, leadId: "a", title: "T", combinedId: "c1" })
    const after = group.map((m) => ({
      ...m,
      status: "combined",
      formData: { ...m.formData, ...plan.memberPatches[m.id] },
    })) as Submission[]
    const undo = planUndo({ members: after, combinedId: "c1", decidedByEmail: "avery@es2.demo", decidedBy: "Avery", decidedAt: "2026-12-04T15:00:00Z", decision: "consolidated", users, leadId: "a" })
    expect(undo.memberPatches.bb.reviewStatus).toBe("submitted")
    expect(undo.memberPatches.a.reviewStatus).toBe("in_review")
    expect(undo.memberPatches.a.combinedInto).toBeUndefined()
    expect(undo.memberPatches.a.rationalization).toBeUndefined()
    expect(undo.removeId).toBe("c1")
    expect(undo.told.length).toBe(6)
  })
})

describe("canUndoToday", () => {
  it("is true until 11:59 pm Eastern the same day", () => {
    expect(canUndoToday("2026-12-04T14:00:00Z", new Date("2026-12-05T03:58:00Z"))).toBe(true) // 10:58 pm ET
    expect(canUndoToday("2026-12-04T14:00:00Z", new Date("2026-12-05T05:00:00Z"))).toBe(false) // midnight ET
  })
})

describe("counting", () => {
  it("excludes combined members once, keeps the combined idea", () => {
    const combinedMember = mkSub("m", "atr", "Mia", { combinedInto: { combinedId: "k" } }, "combined")
    const idea = mkSub("k", "bts", "Andre", { combinedFrom: { members: [] } })
    expect(isCombinedMember(combinedMember)).toBe(true)
    expect(isCombinedIdea(idea)).toBe(true)
    expect(getStatus(combinedMember)).toBe("combined")
    expect(withoutCombinedMembers([a, combinedMember, idea]).map((s) => s.id)).toEqual(["a", "k"])
  })
})

describe("a combined member is read only on the server", () => {
  it("refuses a change from a reviewer, accepts an unchanged copy", async () => {
    const { authorizeWrite } = await import("@/lib/serverAccess")
    const existing = { ...mkSub("m", "atr", "Mia", { combinedInto: { combinedId: "k" } }, "combined"), businessUnit: "atr" } as Submission
    const session = { userId: "u", email: "alan@es2.demo", name: "Alan", role: "reviewer", businessUnit: "atr", loggedInAt: "" } as never
    const args = { session, existing, now: "2026-12-04T15:00:00Z", bureauTier: true, alreadyHave: false, reviewerDecides: false, departmentFinalApproval: false }
    const refused = authorizeWrite({ ...args, formData: { ...(existing.formData as object), reviewStatus: "approved" } as never })
    expect(refused.ok).toBe(false)
    expect((refused as { status: number }).status).toBe(409)
    const same = authorizeWrite({ ...args, formData: { ...(existing.formData as object) } as never })
    expect(same.ok).toBe(true)
  })
})
