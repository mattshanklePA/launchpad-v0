// FIX-28 (ES2): the browser's call to /api/combine and /api/updates.

import type { AppUpdate } from "@/lib/updates"

export type CombineCall = { action: "combine" | "keep_separate" | "undo"; clusterId: string; leadId?: string; title?: string; reason?: string }
export type CombineAnswer = { told: { name: string; why: string }[]; combinedId?: string }

export async function sendCombine(call: CombineCall): Promise<CombineAnswer> {
  const res = await fetch("/api/combine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(call) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : "Could not record the decision")
  return { told: body.told ?? [], combinedId: body.combinedId }
}

export async function fetchUpdates(): Promise<AppUpdate[]> {
  try {
    const res = await fetch("/api/updates", { cache: "no-store" })
    if (!res.ok) return []
    const body = await res.json()
    return Array.isArray(body?.updates) ? body.updates : []
  } catch {
    return []
  }
}

export async function markUpdateRead(id: string): Promise<void> {
  try {
    await fetch("/api/updates", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) })
  } catch {
    // An update that could not be marked read simply shows again.
  }
}
