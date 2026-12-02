// IB-1: browser helper for /api/next-step. Updates the in-memory cache the same
// way patchSubmissionFormData does, so screens refresh.

import { getCachedSubmissions, setCachedSubmissions, isSubmissionsTruncated } from "@/lib/dataCache"
import type { NextStep, NextStepChange } from "@/lib/nextSteps"

export type SaveNextStepResult = { ok: true; nextStep: NextStep } | { ok: false; error: string }

export async function saveNextStepChange(id: string, change: NextStepChange): Promise<SaveNextStepResult> {
  try {
    const res = await fetch("/api/next-step", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submissionId: id, change }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body?.nextStep) return { ok: false, error: typeof body?.error === "string" ? body.error : "Could not save" }
    const nextStep = body.nextStep as NextStep
    setCachedSubmissions(
      getCachedSubmissions().map((s) => (s.id === id ? { ...s, formData: { ...(s.formData as Record<string, unknown>), nextStep } as typeof s.formData } : s)),
      isSubmissionsTruncated(),
    )
    return { ok: true, nextStep }
  } catch (error) {
    console.error("saveNextStepChange threw:", error)
    return { ok: false, error: "Could not save" }
  }
}
