// @vitest-environment jsdom
// The overlap-group advice card's heading is tenant wording: ES2 "Plumb's advice",
// uspto, doc and dow "Plumb recommends".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

const assessCluster = vi.fn()
vi.mock("@/app/cluster-actions", () => ({ assessCluster: (...a: unknown[]) => assessCluster(...a) }))

import { PlumbClusterRecommendation } from "./plumb-cluster-recommendation"
import { initialFormData } from "@/lib/steps"
import type { Submission } from "@/lib/submissions"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const members = ["m1", "m2"].map((id) => ({
  id,
  submittedAt: "2026-01-01T00:00:00.000Z",
  status: "submitted",
  businessUnit: "ita",
  formData: { ...initialFormData },
})) as unknown as Submission[]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  assessCluster.mockReset()
  assessCluster.mockResolvedValue({ recommendation: "keep_separate", headline: "H", reasons: ["One."], tradeoff: "T" })
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  delete process.env.NEXT_PUBLIC_TENANT
})

async function renderFor(tenant: string): Promise<string> {
  process.env.NEXT_PUBLIC_TENANT = tenant
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(<PlumbClusterRecommendation members={members} />)
    await Promise.resolve()
    await Promise.resolve()
  })
  return container.textContent || ""
}

describe("PlumbClusterRecommendation heading", () => {
  it("es2: Plumb's advice", async () => {
    const t = await renderFor("es2")
    expect(t).toContain("Plumb's advice")
    expect(t).not.toContain("Plumb recommends")
  })
  for (const tenant of ["uspto", "doc", "dow"]) {
    it(`${tenant}: Plumb recommends`, async () => {
      const t = await renderFor(tenant)
      expect(t).toContain("Plumb recommends")
      expect(t).not.toContain("Plumb's advice")
    })
  }
})
