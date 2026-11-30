import { describe, expect, it } from "vitest"
import { impactedUsersLabel } from "./impactedUsersLabel"
import { plumbReadInput } from "./plumbRead"
import { clusterMemberSummary } from "./clusterPrompt"
import { initialFormData } from "./steps"
import type { Submission } from "./submissions"

describe("impactedUsersLabel", () => {
  it("maps all four codes to readable labels", () => {
    expect(impactedUsersLabel("lt_10")).toBe("Fewer than 10 users")
    expect(impactedUsersLabel("10_50")).toBe("10–50 users")
    expect(impactedUsersLabel("50_500")).toBe("50–500 users")
    expect(impactedUsersLabel("gt_500")).toBe("More than 500 users")
  })
  it("returns an unknown value unchanged", () => {
    expect(impactedUsersLabel("about 20")).toBe("about 20")
    expect(impactedUsersLabel("")).toBe("")
    expect(impactedUsersLabel(undefined)).toBe("")
  })
})

describe("AI input for an idea with 10_50", () => {
  const sub = {
    id: "a1",
    submittedAt: "2026-01-01T00:00:00.000Z",
    status: "submitted",
    businessUnit: "ita",
    formData: { ...initialFormData, useCaseTitle: "T", impactedUsersCount: "10_50" },
  } as unknown as Submission

  it("overlap-group advice input shows 10–50 users and never 10_50", () => {
    const text = clusterMemberSummary(sub, 0)
    expect(text).toContain("10–50 users")
    expect(text).not.toContain("10_50")
  })
  it("Plumb read input shows 10–50 users and never 10_50", () => {
    const text = plumbReadInput(sub.formData as unknown as Record<string, unknown>)
    expect(text).toContain("10–50 users")
    expect(text).not.toContain("10_50")
  })
})
