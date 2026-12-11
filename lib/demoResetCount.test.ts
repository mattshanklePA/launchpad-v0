import { describe, it, expect } from "vitest"
import { demoSeedSubmissions } from "@/lib/seedSubmissionsDemo"
import { demo } from "@/lib/tenant/demo"
import { clusterDuplicates } from "@/lib/rationalization"
import { readNextStep } from "@/lib/nextSteps"
import { getStatus, getBusinessUnit } from "@/lib/reviewWorkflow"
import type { Submission } from "@/lib/submissions"

// U3-4 (#496): the numbers a presenter reads after Reset Demo Data on the demo
// site. Worked out from the sample set and the demo settings with the same
// functions the screens use. See docs/demo-site-reset-count.md.

export function resetCount(set: Submission[]) {
  const components = demo.unit.options.map((o) => o.value).filter((v) => v !== "other")
  return {
    ideas: set.length,
    componentsWithAnIdea: components.filter((c) => set.some((s) => getBusinessUnit(s) === c)).length,
    components: components.length,
    overlapGroups: clusterDuplicates(set, demo).length,
    highImpact: set.filter((s) => (s.formData as unknown as Record<string, unknown>).highImpact === "high_impact").length,
    decided: set.filter((s) => ["approved", "rejected"].includes(getStatus(s))).length,
    // U3-5: cleared ideas that have a next step, and the ones still waiting for one.
    clearedWithNextStep: set.filter((s) => getStatus(s) === "approved" && readNextStep(s) !== null).length,
    clearedWaiting: set.filter((s) => getStatus(s) === "approved" && readNextStep(s) === null).length,
  }
}

// 40, 6 of 6 and 3 are fixed by the issue. 6 and 17 are what U3-1 built.
const PINNED = { ideas: 40, componentsWithAnIdea: 6, components: 6, overlapGroups: 3, highImpact: 6, decided: 17, clearedWithNextStep: 8, clearedWaiting: 3 }

describe("demo site reset count (U3-4)", () => {
  it("the sample set as built gives the pinned count", () => {
    expect(resetCount(demoSeedSubmissions)).toEqual(PINNED)
  })

  it("a copy of the set with one idea removed does not give the pinned count", () => {
    const copy = demoSeedSubmissions.slice(1)
    expect(copy).toHaveLength(39)
    expect(resetCount(copy)).not.toEqual(PINNED)
    expect(resetCount(copy).ideas).toBe(39)
  })

  it("fails with one overlapping idea removed from a copy of the set", () => {
    const copy = demoSeedSubmissions.filter((s) => s.id !== "demo-ocio-help-desk-assistant")
    expect(resetCount(copy).overlapGroups).toBe(2)
  })
})
