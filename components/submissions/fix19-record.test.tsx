// FIX-19: the review step screen's side panel prints an option's label, never its stored code word.
import { describe, it, expect } from "vitest"
import { ReviewStepList } from "@/components/submissions/review-step-list"
import { render } from "@/components/cockpit/test-utils"
import { es2 } from "@/lib/tenant/es2"
import { es2SeedSubmissions } from "@/lib/seedSubmissionsEs2"
import type { Submission } from "@/lib/submissions"
import type { FormData } from "@/lib/steps"

describe("record side panel", () => {
  it("prints the label for training_developer, never the underscore word", () => {
    const base = es2SeedSubmissions[0]
    const sub: Submission = {
      ...base,
      formData: { ...base.formData, targetAudience: "training_developer", targetUserSummary: "", targetUserContext: "" } as unknown as FormData,
    }
    const el = render(<ReviewStepList steps={[]} currentStepKey="disposition" onNavigateStep={() => {}} tenant={es2} submission={sub} status="in_review" />)
    expect(el.textContent).toContain("Training Developer")
    expect(el.textContent).not.toContain("training_developer")
  })
})
